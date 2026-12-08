# GymBuddy

AI 健身訓練助手：揀今日要練嘅部位同有咩器材 → 自動排課 → 帶住你完成每一組（lb / reps）→ 進度寫入本機紀錄。

純網站，放喺 GitHub Pages：**https://kentai1114.github.io/GymBuddy/**

資料存喺瀏覽器 LocalStorage。冇 API Key 都可以用本地規則排課。

## 登入密碼

網站要打密碼先入到。密碼唔會放入 code，係 build 嗰陣由 GitHub secret 計成 hash。

1. Repo → **Settings → Secrets and variables → Actions → New repository secret**
2. Name 填 `GYM_PASSWORD`，Secret 填密碼（最少 8 個字）
3. 再 push 或者去 **Actions** re-run `Deploy GitHub Pages`

- 連續錯 5 次會鎖 15 分鐘，之後每次再鎖時間加倍（最長 24 小時）
- 登入咗嘅機會記住 30 日；設定 → 個人資料 → **登出呢部機**
- 改密碼：改個 secret 再 deploy，所有機都要重新登入
- 冇設 secret，deploy 會失敗（唔會出一個冇密碼嘅版本）

> GitHub Pages 只係放靜態檔案，所以檢查同鎖定都喺瀏覽器做。擋到一般人，但識寫 code 嘅人可以繞過；如果要真正後端驗證，要另外加伺服器。

## 開發

```bash
cd ~/Desktop/Project/GymBuddy
npm install
npm run dev
```

打開 **http://localhost:5173/**。本機 `.env` 冇 `GYM_PASSWORD` 就唔使登入；要試登入畫面，或者喺本機 `npm run build`，就喺 `.env` 加 `GYM_PASSWORD=...`。

如果 `npm` command not found：`export PATH="$HOME/.local/node/bin:$PATH"`（可寫入 `~/.zshrc`）。

## 功能

| 頁面 | 做咩 |
|------|------|
| **訓練** | 揀肌群、時長同有咩器材，產生課表；記重量（lb）/ reps、休息計時（完咗會響同震）、訓練時螢幕保持常亮、示範片同文字教學 |
| **紀錄** | 日曆、過往訓練、肌肉恢復（按組數、重量同輔助肌群計 0–100%，撳一下可以按感覺手動調） |
| **我** | 個人資料、登出 |

課表可以加、刪、調次序（排好之後同訓練中途都得）、即場換動作（只會列你有器材做到嘅，撳落去可以先睇示範同做法）、「換一套」最少一半動作同上一套唔同、完成後有時間／訓練量／估算消耗。

## 接 ChatGPT

本機喺 `.env` 填：

```
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-6-luna
```

GitHub Pages：Repo → **Settings → Secrets and variables → Actions** 加 `OPENAI_API_KEY` 同 `OPENAI_MODEL` 兩個 secret，再 deploy。

- Key 會用登入密碼（`GYM_PASSWORD`）加密先放入網站，JS 入面只有亂碼；登入時先喺瀏覽器解開。
- 知道密碼嘅人就攞得到個 key，所以密碼要夠長、唔好同其他地方共用。
- 改咗 key 或密碼之後，每部機要重新登入一次。
- 冇 key：用本地規則排課。

## GitHub Pages 設定

**Source 一定要揀 GitHub Actions**，唔好揀 Deploy from a branch。揀錯會上載原始 `index.html`，頁面空白。

1. Repo → **Settings → Pages → Build and deployment → Source** 揀 **GitHub Actions**
2. 設好上面嘅 `GYM_PASSWORD` secret
3. **Actions** → `Deploy GitHub Pages` → 最新嗰次 → **Re-run jobs**（或再 push）
4. workflow 變綠色之後打開上面網址（硬 refresh：`⌘⇧R`）

## 示範片來源

137 個動作全部有示範片，來源見 `public/demos/SOURCE.txt`。換動作清單用嘅縮圖喺 `public/demos/posters/`，加新片之後用 `python3 scripts/make_posters.py .` 重新整。
