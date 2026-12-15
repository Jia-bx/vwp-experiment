VWP 本地技术测试模板（jsPsych 8.3.0 + WebGazer）
1. 解压全部文件，用 VS Code 打开此目录（不要只打开 index.html）。
2. 安装 Live Server 扩展，右击 index.html，选择 Open with Live Server，用 Chrome 打开 localhost 或 127.0.0.1 页面。
3. 同意后进入全屏，授权摄像头，完成校准与验证。示例验证标准为每点 150 CSS 像素内至少 70% 的采样，最多两次；失败仅供继续技术测试。
4. 完成 1 个练习、4 个测试 trial，点击下载 JSON 与 CSV。JSON 保留原始坐标与验证数据，CSV 为有效坐标的长格式。没有有效坐标的 trial 需从 JSON 检查，CSV 不代表完整采样时间轴。音频时间为试次起点近似，不能视为实测语音起点。
5. images 和 audio 中为合成测试材料；替换为自己的图片和录音，并在 materials.csv 中填写相对路径、条件、唯一 item_id、practice/main，以及关键语音在音频文件中的起点（ms，未知可留空）。Excel 另存 CSV UTF-8。确保音频不长于 audioWindow。
6. 在 experiment.js 顶部 CONFIG 修改时长、验证阈值。位置安排仅作示例：随机顺序下目标位置循环，其他角色随机；正式实验需要跨条件及被试的平衡、漂移检测、真实音频同步、缺失与退出处理、伦理审批及数据回收。
7. 需要网络加载 CDN 资源；当前未配置服务器数据上传，也未实测摄像头，仅做了 JS 语法检查。正式数据不要放在公开网页仓库里。
