# Returns the full path of a Python 3.9+ interpreter, or nothing.
function Find-Python {
    $tries = @(@('py', '-3'), @('python'), @('python3'))
    Get-ChildItem "$env:LOCALAPPDATA\Programs\Python\Python3*\python.exe" -ErrorAction SilentlyContinue |
        Sort-Object { [int]($_.Directory.Name -replace '\D') } -Descending | ForEach-Object { $tries += , @($_.FullName) }
    foreach ($t in $tries) {
        if (-not (Get-Command $t[0] -ErrorAction SilentlyContinue)) { continue }
        $more = @($t | Select-Object -Skip 1)
        try {
            $path = & $t[0] @more -c "import sys; print(sys.executable if sys.version_info >= (3, 9) else '')" 2>$null
            if ($LASTEXITCODE -eq 0 -and $path) { return "$path".Trim() }
        } catch { }
    }
}
