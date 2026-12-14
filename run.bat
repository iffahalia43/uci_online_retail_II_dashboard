@echo off
setlocal
cd /d "%~dp0"

set "JAVAC_BIN=javac"
set "JAVA_BIN=java"

where javac >nul 2>nul
if errorlevel 1 (
    if exist "C:\Program Files\Java\jdk1.8.0_202\bin\javac.exe" (
        set "JAVAC_BIN=C:\Program Files\Java\jdk1.8.0_202\bin\javac.exe"
        set "JAVA_BIN=C:\Program Files\Java\jdk1.8.0_202\bin\java.exe"
    ) else if defined JAVA_HOME (
        set "JAVAC_BIN=%JAVA_HOME%\bin\javac.exe"
        set "JAVA_BIN=%JAVA_HOME%\bin\java.exe"
    ) else (
        echo ERROR: javac not found in PATH or JAVA_HOME. Please install a JDK.
        pause
        exit /b 1
    )
)

if not exist out mkdir out
echo Compiling Java analytics server...
"%JAVAC_BIN%" -encoding UTF-8 -d out src\RetailAnalyticsEngine.java src\RetailWebServer.java
if errorlevel 1 (
    echo Compilation failed.
    pause
    exit /b 1
)

echo Starting server on http://127.0.0.1:8080/ ...
"%JAVA_BIN%" -cp out RetailWebServer 8080
