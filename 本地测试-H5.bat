@echo off
chcp 65001 >nul
cd /d "%~dp0"
title LibreTV App H5 本地测试

where node >nul 2>&1
if errorlevel 1 (
  echo [错误] 未检测到 Node.js
  pause
  exit /b 1
)

if not exist "node_modules\vite" (
  echo 正在安装依赖，请稍候...
  call npm install --registry=https://registry.npmmirror.com
  if errorlevel 1 (
    echo 镜像安装失败，可改试：npm install --registry=https://registry.npmjs.org/
    pause
    exit /b 1
  )
)

echo.
echo 启动后浏览器打开提示的本地地址（一般是 http://localhost:5173 ）
echo 可测：搜索、同名合并、换源、进度、自动连播、源停用
echo 播放在浏览器里可能受限，完整播放体验请用 HBuilderX 真机运行
echo.
call npm run dev:h5
pause
