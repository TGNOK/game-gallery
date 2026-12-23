// Mac 外壳：启动本机后台，用独立窗口显示画廊。
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>

static NSString *const kBase = @"http://127.0.0.1:8765";

// 菜单和提示跟随 Mac 的系统语言
static NSString *T(NSString *zh, NSString *en) {
    return [NSLocale.preferredLanguages.firstObject hasPrefix:@"zh"] ? zh : en;
}
static NSString *AppName(void) {
    return [NSBundle.mainBundle objectForInfoDictionaryKey:@"CFBundleName"] ?: @"Game Gallery";
}

@interface App : NSObject <NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate>
@property (strong) NSWindow *window;
@property (strong) WKWebView *web;
@property (strong) NSTextField *note;
@property (strong) NSTask *server;
@property (strong) NSURLSession *net;
@property (assign) int tries;
@property (assign) BOOL ready;
@end

@implementation App

- (NSString *)logPath {
    return [NSHomeDirectory() stringByAppendingPathComponent:@"Library/Logs/TGNOK-Gallery.log"];
}

#pragma mark 启动

- (void)applicationDidFinishLaunching:(NSNotification *)n {
    [self buildMenu];
    NSURLSessionConfiguration *c = [NSURLSessionConfiguration ephemeralSessionConfiguration];
    c.connectionProxyDictionary = @{};
    c.timeoutIntervalForRequest = 60;
    self.net = [NSURLSession sessionWithConfiguration:c];

    self.window = [[NSWindow alloc] initWithContentRect:NSMakeRect(0, 0, 1320, 860)
        styleMask:NSWindowStyleMaskTitled | NSWindowStyleMaskClosable | NSWindowStyleMaskMiniaturizable | NSWindowStyleMaskResizable
        backing:NSBackingStoreBuffered defer:NO];
    self.window.releasedWhenClosed = NO;
    self.window.title = AppName();
    self.window.titlebarAppearsTransparent = YES;
    self.window.titleVisibility = NSWindowTitleHidden;
    self.window.minSize = NSMakeSize(480, 480);
    self.window.collectionBehavior = NSWindowCollectionBehaviorFullScreenPrimary;
    [self paintLight:NO];

    WKWebViewConfiguration *cfg = [[WKWebViewConfiguration alloc] init];
    cfg.applicationNameForUserAgent = @"TGNOKApp/1";
    NSView *box = self.window.contentView;
    self.web = [[WKWebView alloc] initWithFrame:box.bounds configuration:cfg];
    self.web.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    self.web.navigationDelegate = self;
    self.web.UIDelegate = self;
    self.web.allowsBackForwardNavigationGestures = YES;
    self.web.hidden = YES;
    [box addSubview:self.web];

    self.note = [NSTextField labelWithString:T(@"正在打开画廊…", @"Opening the gallery…")];
    self.note.alignment = NSTextAlignmentCenter;
    self.note.textColor = [NSColor colorWithSRGBRed:.73 green:.75 blue:.84 alpha:1];
    self.note.font = [NSFont systemFontOfSize:15];
    self.note.frame = NSMakeRect(0, box.bounds.size.height / 2 - 12, box.bounds.size.width, 24);
    self.note.autoresizingMask = NSViewWidthSizable | NSViewMinYMargin | NSViewMaxYMargin;
    [box addSubview:self.note];

    [self.window center];
    [self.window setFrameAutosaveName:@"main"];
    [self.window makeKeyAndOrderFront:nil];
    [NSApp activateIgnoringOtherApps:YES];
    [self start];
}

- (NSString *)folder {
    NSFileManager *fm = NSFileManager.defaultManager;
    NSUserDefaults *d = NSUserDefaults.standardUserDefaults;
    NSMutableArray *list = [NSMutableArray array];
    if ([d stringForKey:@"folder"]) [list addObject:[d stringForKey:@"folder"]];
    NSString *built = [NSBundle.mainBundle objectForInfoDictionaryKey:@"GalleryFolder"];
    if (built) [list addObject:built];
    for (NSString *p in list)
        if ([fm fileExistsAtPath:[p stringByAppendingPathComponent:@"mac/start.sh"]]) return p;
    while (YES) {
        NSOpenPanel *o = [NSOpenPanel openPanel];
        o.canChooseFiles = NO;
        o.canChooseDirectories = YES;
        o.message = T(@"没有找到画廊的文件夹。请选择「game-gallery」文件夹（里面有 server.py）。", @"The gallery folder was not found. Choose the folder that contains server.py.");
        o.prompt = T(@"选择", @"Choose");
        if ([o runModal] != NSModalResponseOK) return nil;
        NSString *p = o.URL.path;
        if ([fm fileExistsAtPath:[p stringByAppendingPathComponent:@"mac/start.sh"]]) {
            [d setObject:p forKey:@"folder"];
            return p;
        }
    }
}

- (void)start {
    NSString *dir = [self folder];
    if (!dir) { [NSApp terminate:nil]; return; }
    [NSFileManager.defaultManager createFileAtPath:self.logPath contents:[NSData data] attributes:nil];
    NSFileHandle *log = [NSFileHandle fileHandleForWritingAtPath:self.logPath];
    NSTask *t = [[NSTask alloc] init];
    t.executableURL = [NSURL fileURLWithPath:@"/bin/bash"];
    t.arguments = @[[dir stringByAppendingPathComponent:@"mac/start.sh"]];
    t.standardInput = NSFileHandle.fileHandleWithNullDevice;
    if (log) { t.standardOutput = log; t.standardError = log; }
    __weak App *me = self;
    t.terminationHandler = ^(NSTask *x) {
        int code = x.terminationStatus;
        dispatch_async(dispatch_get_main_queue(), ^{
            // 0：后台本来就在运行，直接用它
            if (code != 0 && me && !me.ready && x == me.server) [me fail];
        });
    };
    NSError *err = nil;
    self.tries = 0;
    self.server = t;
    if (![t launchAndReturnError:&err]) { [self fail]; return; }
    [self poll];
}

- (void)poll {
    if (self.ready || self.tries < 0) return;
    __weak App *me = self;
    // 等启动脚本处理完旧版后台（第一次还要等用户允许访问文件夹），再去连接
    NSString *log = [NSString stringWithContentsOfFile:self.logPath encoding:NSUTF8StringEncoding error:nil];
    if (![log containsString:@"READY"]) {
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(.2 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{ [me poll]; });
        return;
    }
    if (++self.tries > 80) { [self fail]; return; }
    NSURL *u = [NSURL URLWithString:[kBase stringByAppendingString:@"/api/version"]];
    [[self.net dataTaskWithURL:u completionHandler:^(NSData *data, NSURLResponse *r, NSError *e) {
        BOOL ok = !e && [(NSHTTPURLResponse *)r statusCode] == 200;
        dispatch_async(dispatch_get_main_queue(), ^{
            if (ok) {
                me.ready = YES;
                [me.web loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:[kBase stringByAppendingString:@"/"]]]];
            } else {
                dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(.4 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{ [me poll]; });
            }
        });
    }] resume];
}

- (void)fail {
    if (self.tries < 0) return;
    self.tries = -1;
    NSString *log = [NSString stringWithContentsOfFile:self.logPath encoding:NSUTF8StringEncoding error:nil] ?: @"";
    if (log.length > 600) log = [log substringFromIndex:log.length - 600];
    NSAlert *a = [[NSAlert alloc] init];
    a.messageText = T(@"画廊没有打开", @"The gallery did not open");
    a.informativeText = log.length ? log : T(@"如果刚才拒绝了访问「文稿」文件夹，请到「系统设置 → 隐私与安全性 → 文件与文件夹」里打开，再试一次。", @"If you denied access to the folder, allow it in System Settings → Privacy & Security → Files & Folders, then try again.");
    [a addButtonWithTitle:T(@"再试一次", @"Try Again")];
    [a addButtonWithTitle:T(@"退出", @"Quit")];
    if ([a runModal] == NSAlertFirstButtonReturn) {
        NSTask *old = self.server;
        self.server = nil;
        if (old.isRunning) [old terminate];
        [self start];
    } else {
        [NSApp terminate:nil];
    }
}

- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)a { return YES; }
- (BOOL)applicationSupportsSecureRestorableState:(NSApplication *)a { return YES; }
- (void)applicationWillTerminate:(NSNotification *)n {
    self.tries = -1;
    self.ready = YES;
    if (self.server.isRunning) [self.server terminate];
}

#pragma mark 页面

- (void)paintLight:(BOOL)light {
    self.window.backgroundColor = light ? NSColor.whiteColor : [NSColor colorWithSRGBRed:7/255. green:11/255. blue:24/255. alpha:1];
    self.window.appearance = [NSAppearance appearanceNamed:light ? NSAppearanceNameAqua : NSAppearanceNameDarkAqua];
}

- (BOOL)isLocal:(NSURL *)u {
    return [u.host isEqualToString:@"127.0.0.1"] || [u.scheme isEqualToString:@"about"] || [u.scheme isEqualToString:@"blob"];
}

- (void)outside:(NSURL *)u {
    if ([u.scheme isEqualToString:@"https"] || [u.scheme isEqualToString:@"http"]) [NSWorkspace.sharedWorkspace openURL:u];
}

- (void)webView:(WKWebView *)w decidePolicyForNavigationAction:(WKNavigationAction *)act decisionHandler:(void (^)(WKNavigationActionPolicy))done {
    NSURL *u = act.request.URL;
    if ([self isLocal:u] && [u.path isEqualToString:@"/api/export"]) { done(WKNavigationActionPolicyCancel); [self export:u]; return; }
    BOOL main = act.targetFrame == nil || act.targetFrame.isMainFrame;
    if (main && ![self isLocal:u]) { done(WKNavigationActionPolicyCancel); [self outside:u]; return; }
    done(WKNavigationActionPolicyAllow);
}

- (WKWebView *)webView:(WKWebView *)w createWebViewWithConfiguration:(WKWebViewConfiguration *)c forNavigationAction:(WKNavigationAction *)act windowFeatures:(WKWindowFeatures *)f {
    NSURL *u = act.request.URL;
    if (u && ![u.scheme isEqualToString:@"about"]) {
        if ([self isLocal:u]) [w loadRequest:act.request]; else [self outside:u];
    }
    return nil;
}

- (void)webView:(WKWebView *)w didCommitNavigation:(WKNavigation *)nav {
    [self paintLight:[w.URL.path hasPrefix:@"/edit"]];
}

- (void)webView:(WKWebView *)w didFinishNavigation:(WKNavigation *)nav {
    self.note.hidden = YES;
    w.hidden = NO;
    [self.window makeFirstResponder:w];
}

- (void)webViewWebContentProcessDidTerminate:(WKWebView *)w { [w reload]; }

- (void)export:(NSURL *)u {
    NSDateFormatter *f = [[NSDateFormatter alloc] init];
    f.locale = [NSLocale localeWithLocaleIdentifier:@"en_US_POSIX"];
    f.dateFormat = @"yyyy-MM-dd";
    NSSavePanel *s = [NSSavePanel savePanel];
    s.nameFieldStringValue = [NSString stringWithFormat:T(@"%@备份 %@.zip", @"%@ Backup %@.zip"), AppName(), [f stringFromDate:[NSDate date]]];
    __weak App *me = self;
    [s beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse r) {
        if (r != NSModalResponseOK) return;
        NSURL *to = s.URL;
        [[me.net dataTaskWithURL:u completionHandler:^(NSData *data, NSURLResponse *resp, NSError *e) {
            BOOL ok = !e && [(NSHTTPURLResponse *)resp statusCode] == 200 && data.length && [data writeToURL:to atomically:YES];
            dispatch_async(dispatch_get_main_queue(), ^{
                if (ok) { [NSWorkspace.sharedWorkspace activateFileViewerSelectingURLs:@[to]]; return; }
                NSAlert *a = [[NSAlert alloc] init];
                a.messageText = T(@"备份没有存下来", @"The backup was not saved");
                a.informativeText = T(@"请换一个位置再试。", @"Choose another location and try again.");
                [a beginSheetModalForWindow:me.window completionHandler:nil];
            });
        }] resume];
    }];
}

#pragma mark 网页里的对话框和选文件

- (void)webView:(WKWebView *)w runJavaScriptAlertPanelWithMessage:(NSString *)m initiatedByFrame:(WKFrameInfo *)f completionHandler:(void (^)(void))done {
    NSAlert *a = [[NSAlert alloc] init];
    a.messageText = m;
    [a beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse r) { done(); }];
}

- (void)webView:(WKWebView *)w runJavaScriptConfirmPanelWithMessage:(NSString *)m initiatedByFrame:(WKFrameInfo *)f completionHandler:(void (^)(BOOL))done {
    NSAlert *a = [[NSAlert alloc] init];
    a.messageText = m;
    [a addButtonWithTitle:T(@"好", @"OK")];
    [a addButtonWithTitle:T(@"取消", @"Cancel")];
    [a beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse r) { done(r == NSAlertFirstButtonReturn); }];
}

- (void)webView:(WKWebView *)w runJavaScriptTextInputPanelWithPrompt:(NSString *)m defaultText:(NSString *)text initiatedByFrame:(WKFrameInfo *)f completionHandler:(void (^)(NSString *))done {
    NSAlert *a = [[NSAlert alloc] init];
    a.messageText = m;
    [a addButtonWithTitle:T(@"好", @"OK")];
    [a addButtonWithTitle:T(@"取消", @"Cancel")];
    NSTextField *t = [[NSTextField alloc] initWithFrame:NSMakeRect(0, 0, 240, 24)];
    t.stringValue = text ?: @"";
    a.accessoryView = t;
    a.window.initialFirstResponder = t;
    [a beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse r) { done(r == NSAlertFirstButtonReturn ? t.stringValue : nil); }];
}

- (void)webView:(WKWebView *)w runOpenPanelWithParameters:(WKOpenPanelParameters *)p initiatedByFrame:(WKFrameInfo *)f completionHandler:(void (^)(NSArray<NSURL *> *))done {
    NSOpenPanel *o = [NSOpenPanel openPanel];
    o.canChooseFiles = YES;
    o.canChooseDirectories = NO;
    o.allowsMultipleSelection = p.allowsMultipleSelection;
    [o beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse r) { done(r == NSModalResponseOK ? o.URLs : nil); }];
}

#pragma mark 菜单

- (void)home:(id)x { if (self.ready) [self.web loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:[kBase stringByAppendingString:@"/"]]]]; }
- (void)editMode:(id)x { if (self.ready) [self.web loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:[kBase stringByAppendingString:@"/edit.html"]]]]; }
- (void)again:(id)x { if (self.ready) [self.web reload]; }
- (void)back:(id)x { [self.web goBack]; }
- (void)forward:(id)x { [self.web goForward]; }
- (void)backup:(id)x { if (self.ready) [self export:[NSURL URLWithString:[kBase stringByAppendingString:@"/api/export"]]]; }
- (void)browser:(id)x { [NSWorkspace.sharedWorkspace openURL:[NSURL URLWithString:kBase]]; }

- (NSMenu *)menu:(NSString *)title in:(NSMenu *)bar {
    NSMenuItem *i = [[NSMenuItem alloc] initWithTitle:title action:nil keyEquivalent:@""];
    NSMenu *m = [[NSMenu alloc] initWithTitle:title];
    i.submenu = m;
    [bar addItem:i];
    return m;
}

- (void)buildMenu {
    NSMenu *bar = [[NSMenu alloc] init];
    NSMenu *m = [self menu:AppName() in:bar];
    [m addItemWithTitle:[T(@"关于", @"About ") stringByAppendingString:AppName()] action:@selector(orderFrontStandardAboutPanel:) keyEquivalent:@""];
    [m addItem:[NSMenuItem separatorItem]];
    [m addItemWithTitle:[T(@"隐藏", @"Hide ") stringByAppendingString:AppName()] action:@selector(hide:) keyEquivalent:@"h"];
    [m addItemWithTitle:[T(@"退出", @"Quit ") stringByAppendingString:AppName()] action:@selector(terminate:) keyEquivalent:@"q"];

    m = [self menu:T(@"文件", @"File") in:bar];
    [m addItemWithTitle:T(@"导出备份…", @"Export Backup…") action:@selector(backup:) keyEquivalent:@"s"].target = self;
    [m addItemWithTitle:T(@"在浏览器中打开", @"Open in Browser") action:@selector(browser:) keyEquivalent:@""].target = self;
    [m addItem:[NSMenuItem separatorItem]];
    [m addItemWithTitle:T(@"关闭窗口", @"Close Window") action:@selector(performClose:) keyEquivalent:@"w"];

    m = [self menu:T(@"编辑", @"Edit") in:bar];
    [m addItemWithTitle:T(@"撤销", @"Undo") action:NSSelectorFromString(@"undo:") keyEquivalent:@"z"];
    [m addItemWithTitle:T(@"重做", @"Redo") action:NSSelectorFromString(@"redo:") keyEquivalent:@"Z"];
    [m addItem:[NSMenuItem separatorItem]];
    [m addItemWithTitle:T(@"剪切", @"Cut") action:@selector(cut:) keyEquivalent:@"x"];
    [m addItemWithTitle:T(@"拷贝", @"Copy") action:@selector(copy:) keyEquivalent:@"c"];
    [m addItemWithTitle:T(@"粘贴", @"Paste") action:@selector(paste:) keyEquivalent:@"v"];
    [m addItemWithTitle:T(@"全选", @"Select All") action:@selector(selectAll:) keyEquivalent:@"a"];

    m = [self menu:T(@"显示", @"View") in:bar];
    [m addItemWithTitle:T(@"画廊", @"Gallery") action:@selector(home:) keyEquivalent:@"1"].target = self;
    [m addItemWithTitle:T(@"编辑模式", @"Edit Mode") action:@selector(editMode:) keyEquivalent:@"2"].target = self;
    [m addItem:[NSMenuItem separatorItem]];
    [m addItemWithTitle:T(@"后退", @"Back") action:@selector(back:) keyEquivalent:@"["].target = self;
    [m addItemWithTitle:T(@"前进", @"Forward") action:@selector(forward:) keyEquivalent:@"]"].target = self;
    [m addItemWithTitle:T(@"重新载入", @"Reload") action:@selector(again:) keyEquivalent:@"r"].target = self;

    m = [self menu:T(@"窗口", @"Window") in:bar];
    [m addItemWithTitle:T(@"最小化", @"Minimize") action:@selector(performMiniaturize:) keyEquivalent:@"m"];
    [m addItemWithTitle:T(@"缩放", @"Zoom") action:@selector(performZoom:) keyEquivalent:@""];
    NSApp.windowsMenu = m;
    NSApp.mainMenu = bar;
}

@end

int main(void) {
    @autoreleasepool {
        NSApplication *app = [NSApplication sharedApplication];
        static App *d;
        d = [[App alloc] init];
        app.delegate = d;
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
        [app run];
    }
    return 0;
}
