$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$javac = Get-Command javac -ErrorAction SilentlyContinue
$java = Get-Command java -ErrorAction SilentlyContinue

if (-not $javac) {
    $fallbackJdk = "C:\Program Files\Java\jdk1.8.0_202\bin"
    if (Test-Path "$fallbackJdk\javac.exe") {
        $javacPath = "$fallbackJdk\javac.exe"
        $javaPath = "$fallbackJdk\java.exe"
    } elseif ($env:JAVA_HOME -and (Test-Path "$env:JAVA_HOME\bin\javac.exe")) {
        $javacPath = "$env:JAVA_HOME\bin\javac.exe"
        $javaPath = "$env:JAVA_HOME\bin\java.exe"
    } else {
        throw "javac not found in PATH or JAVA_HOME."
    }
} else {
    $javacPath = $javac.Source
    $javaPath = $java.Source
}

New-Item -ItemType Directory -Force -Path "out" | Out-Null
Write-Host "Compiling Java analytics server..."
& $javacPath -encoding UTF-8 -d out src\RetailAnalyticsEngine.java src\RetailWebServer.java

Write-Host "Starting server on http://127.0.0.1:8080/ ..."
& $javaPath -cp out RetailWebServer 8080
