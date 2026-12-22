# 发布约定

每次向本仓库提交并推送改动时，必须同时完成版本发布：

1. 递增 `package.json` 的 `version`，并同步更新以下常量：
   - `plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/constants.mjs` 的 `VERSION`
   - `plugins/yiai-video-gen/skills/yiai-video-gen/scripts/lib/constants.mjs` 的 `VERSION`
2. 运行 `npm run check`，确保语法检查与测试全部通过。
3. 提交改动后，为该提交创建与版本号一致的 Git 标签：`v<version>`（例如版本 `0.6.2` 对应标签 `v0.6.2`）。
4. 推送分支和标签到 `origin`，并确认远程分支与标签均指向该提交。
