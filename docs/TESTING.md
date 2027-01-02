# 開發與驗證

從儲存庫根目錄啟動靜態 HTTP 伺服器，再從瀏覽器開啟首頁。直接開啟 HTML 檔案時，瀏覽器可能限制 JavaScript 模組或 JSON 載入。

## 規則與畫面設定測試

以下測試檢查虛構資料、推薦與審核規則、費用分列、家屬頁、配色對比及導覽順序。

    node --test tests/rules.test.mjs

## 重跑導覽測試

請使用 v0.5.4 或更新的展示版，在儲存庫根目錄執行。需要 Node.js、npm 和瀏覽器，驗收環境為 Node.js 24、npm 11、Playwright 1.62.1。安裝時須連網，測試只讀取本機靜態檔。網站執行時不需要 npm 或 Playwright。

    npm install --no-save --package-lock=false --ignore-scripts playwright@1.62.1

若已安裝 Chrome，可在 PowerShell 執行下列兩行。macOS 或 Linux 可用 TOUR_BROWSER=chrome node tests/tour.browser.cjs。

    $env:TOUR_BROWSER = 'chrome'
    node tests/tour.browser.cjs

若使用 Playwright 的 Chromium，請在沒有設定 TOUR_BROWSER 的新終端機執行下列指令。瀏覽器會另行下載，Linux 需具備相應的系統函式庫。

    npx playwright install chromium
    node tests/tour.browser.cjs

預期 375×812、768×1024、1280×900、375×667 均顯示 PASS。若需截圖，執行前將 TOUR_SCREENSHOTS 設為 outputs。node_modules 與 outputs 已由 Git 排除。這項瀏覽器測試須另外執行，未加入 Pages 工作流程。

上述安裝固定測試工具版本，只有本機使用，沒有專案層級的鎖定檔。若日後採用 npm 管理測試相依套件，應將 Playwright 列為 devDependency，提交 package.json 與 package-lock.json，用 npm ci 重現安裝，再執行包含開發相依套件的 npm audit。勿提交 node_modules 或瀏覽器檔案。

## 發布範圍

功能分支經測試與確認後，以保留提交歷史的方式合併至 main。推送 main 會啟動 [Pages 工作流程](../.github/workflows/pages.yml)，先執行 Node 測試，再發布 index.html、app.mjs、engine.mjs 與 rules.json。README、說明文件與測試檔不會加入網站。

[返回專案說明](../README.md)
