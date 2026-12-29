# LexiPet · 词灵

[English](README.md) · [简体中文](README.zh-CN.md)

**收藏过一堆英文词，真正想用的时候，却还是想不起来？**

我以前就常这样。看到时明明懂，离开当时那句话，轮到自己表达就卡住了。

所以我做了词灵 LexiPet。把词和遇见它的原句一起留下，再用自己的话试着说出来。还有一只小宠物，陪你一点点把它们变成自己的表达。

**[现在就去网页版体验 ↗](https://lexipet-public-demo.onrender.com/)** · [本地运行社区版](#run-locally)

![Feeding：和经典 Lexi 一起，用自己的话重新表达收藏的英文句子](docs/images/feeding-rewrite.png)

*截图来自本地 Classic 社区版，使用示例英文文本。*

## 从看得懂，到真的用得出来

- **Forage（采集）** — 阅读时遇到想留下的词，把当时看到的原句一起存下来。
- **Feeding（喂食）** — 回想单词、打下来，再用自己的话表达同一个意思。
- **Digestion（消化）** — 把那些还不太顺手的词带回来，多练一练。

一路上还有经典 Lexi 陪着你。内置词典提供英文释义，中文释义和发音信息则视词条而定。就算查不到某个词，也能留下原句继续练习。[词典来源及归属](THIRD-PARTY.md)。

<details>
<summary>看看一个词是怎么从阅读页面来到 Lexi 的收藏里的</summary>

![Forage 插件：查 gather，显示中文释义，并保存阅读时的原始语境](docs/images/forage-extension.png)

![已保存的收藏：单词和原句都已准备好，随时开始 Feeding](docs/images/saved-collections.png)

</details>

## 还在慢慢做

我之前在 GitHub 上分享过 LexiPet 2.0，这个小项目也一直跟着我的学习需求往前走。这里是本地 Classic 社区版，官网则是独立维护的公开版本。

想试试更多功能、看看它实际是怎么用的？可以先去 **[LexiPet 官网 ↗](https://lexipet-public-demo.onrender.com/)**。以后新的公开版本陆续上线，也可以从这里跟进。

开发中的一些小进展，我也会在小红书分享。搜索 **十元Shian** 就好。

如果哪个环节让你摸不着头脑，或者你想到了更好的练习方式，我很想听听。[提交 Issue](https://github.com/Shian10O/LexiPet-2.0/issues)。

<a name="run-locally"></a>

## 本地运行

社区版是 Classic 浏览器版和配套插件，不含独立桌面宠物。个人核心学习免费，在自己的电脑上运行，不需要 LexiPet 账号，也不进行云同步。

<details>
<summary>本地安装、浏览器插件及可选 AI 配置</summary>

使用 Node.js 24.x 和 pnpm 11.19.0。已在 Windows 上以 Node.js 24.24.0 和离线依赖缓存实测。

进入社区版源码目录：

```bash
pnpm install --frozen-lockfile
pnpm run build
pnpm start
```

打开 **[http://127.0.0.1:4240](http://127.0.0.1:4240)**。

安装浏览器插件：

1. 在 **Forage → Browser Extension** 下载并解压 ZIP。
2. 在 Chrome 打开 `chrome://extensions`，开启开发者模式，点击 **Load unpacked（加载已解压的扩展程序）**，选择包含 `manifest.json` 的解压目录。
3. 刷新 LexiPet，点击 **Connect extension**。你也可以直接把文本粘贴到 Forage。

**AI 可选：** 在 **Settings → AI API Key** 中选择 OpenAI 或智谱（Zhipu），填入自己的模型 ID 和 API Key，一次配置即可。已配对的插件共用这一本地连接。若设备不支持安全保存密钥，Key 仅在当前会话有效；发起 AI 操作时，选取的内容会发送给所选服务商，费用和使用额度按其规则执行。

学习记录留在当前浏览器。清除站点数据或更换设备前，记得在 Settings 导出 **Learning Backup**。

</details>

## 许可

LexiPet 是源码可见（source-available）的软件，并非标准开源。个人非商业使用和自行修改免费；非商业纯源码 fork 可保留原通知、替换品牌与视觉素材后共享。商用或其他打包分发需要书面授权；GitHub 平台原有权利不变。

见[代码许可](LICENSE)、[视觉与品牌](ASSET-LICENSE)和[第三方声明](THIRD-PARTY.md)。第三方原许可不受影响。