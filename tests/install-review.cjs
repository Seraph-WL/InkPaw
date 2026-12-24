// Assemble the offline review from native test captures and browser screenshots.
// Screenshots, the Finder layout illustration and installer art are labeled separately.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'build/install-review');
const version=require('../companion/win/package.json').version;
const lang=['zh','zh-TW','en','ja','ko'];
const stages=[['install','从临时副本启动'],['input','点＋后拖进选取窗口'],['rejected','未接收时的指引'],['dropped','文件选中，等待本人添加'],['fallback','无法直接打开设置时'],['restart','系统要求重启时']];
function verify(file){
  const value=fs.readFileSync(path.join(dir,file));
  if(value.length<300||value.toString('ascii',1,4)!=='PNG')throw Error(file);
}
for(const code of lang)for(const theme of ['light','dark']){
  verify('tools-'+code+'-'+theme+'.png');
  for(const [id] of stages)verify('permissions/'+id+'-'+code+'-'+theme+'.png');
}
for(const key of ['icon-sizes','hero-mac','guide-mac','hero-win','guide-win','hero-phone','dmg-layout-preview','sidebar','header','hello-permission'])verify(key+'.png');
const offers=[['available','发现新版本'],['downloading','正在下载'],['ready','已下载待安装']];
for(const [id] of offers)for(const tone of ['light','dark'])verify('update-dialog-'+id+'-'+tone+'.png');
const page=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>墨爪 · 安装与编程伴侣 ${version}</title>
<style>
:root{--paper:#f7f6f2;--card:white;--text:#1b1e28;--muted:#565d70;--line:#d5dbe6;--gold:#f9cb44;--red:#db4a39}
[data-dark]{color-scheme:dark;--paper:#17181c;--card:#24262d;--text:#faf5e7;--muted:#b1b7c3;--line:#474a56}
*{box-sizing:border-box}body{margin:0 auto;background:radial-gradient(var(--line) .65px,transparent .75px) 0 0/21px 21px,var(--paper);color:var(--text);font:15px/1.7 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif}header{background:var(--card);border-bottom:1px solid var(--line)}
.bar,main,footer{width:min(1120px,92%);margin:auto}.bar,nav,.row,.choices{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.bar{min-height:70px;padding:13px 0}nav{margin-left:auto}a{color:inherit;text-decoration:none}nav a:hover{text-decoration:underline;text-underline-offset:6px}b i{display:inline-grid;place-items:center;width:35px;height:35px;border-radius:8px;font:800 21px serif;background:#fff2d0;border:1.5px solid #171921;box-shadow:0 3px #171921;color:#171921}i+i{background:var(--red);color:white;margin-left:4px}main{padding:20px 0}h1{font-size:clamp(29px,4vw,45px);margin:15px 0 5px;line-height:1.25;letter-spacing:-.02em}h2{font-size:23px;margin:0}h2 em{font-style:normal;color:var(--red);font-variant-numeric:tabular-nums;margin-right:12px}p{color:var(--muted);margin:6px 0 16px}section{background:var(--card);border:1.5px solid var(--text);border-radius:21px;padding:clamp(15px,3vw,34px);margin:25px 0;box-shadow:0 4px #1b1e28;scroll-margin-top:16px}
button,select{font:inherit;font-weight:600;font-size:13px;color:var(--text);background:var(--card);border:1px solid var(--line);border-radius:9px;padding:7px 13px;cursor:pointer}button[aria-pressed=true]{background:var(--gold);color:#1b1e28;border-color:#1b1e28;box-shadow:0 2px #1b1e28}button:hover,select:hover{border-color:var(--text)}.choices{gap:7px;margin-left:auto}.row{justify-content:space-between;align-items:center}figure{margin:0}figure img{display:block;max-width:100%;margin:auto;border-radius:12px;border:1px solid var(--line)}figcaption,small{font-size:13px;color:var(--muted)}figcaption{margin:9px 0 0;text-align:center}a img:hover{outline:2px solid var(--gold)}.two{display:grid;gap:19px;grid-template-columns:repeat(2,minmax(0,1fr));align-items:center}.stats{display:flex;gap:22px;align-items:center;flex-wrap:wrap;font-size:13px;color:var(--muted);padding-top:12px}.stats span::before{content:"";display:inline-block;width:8px;height:8px;background:var(--red);border-radius:99px;margin-right:8px}#app-shot{max-height:740px}
#grant .two{padding:15px 0}.permission img{border-radius:0;border:none;max-height:158px}.os-art{display:flex;gap:20px;justify-content:center;flex-wrap:wrap;align-items:center}footer{padding:0 0 37px}code{font-size:13px}summary{cursor:pointer;font-weight:650}details{border-top:1px dashed var(--line);padding-top:18px;margin-top:22px}.tiny{max-width:340px}a:focus-visible,button:focus-visible{outline:3px solid var(--red)}
@media(max-width:730px){.two{grid-template-columns:1fr}.choices,nav{margin:0}.stats{gap:5px 12px}.bar{gap:10px}h2{font-size:20px}}
</style>
<header><div class="bar"><b><i>墨</i><i>爪</i></b><code>${version}</code>
<nav><a href="#download">首屏</a><a href="#install">安装</a><a href="#grant">输入监控</a><a href="#tools">编程伴侣</a><a href="#updates">软件更新</a></nav></div></header>
<main><h1>从第一次下载，到一起敲键</h1><p>点图可查看原始尺寸。系统选择和安装步骤来自本机预览站，权限面板与开发工具使用隔离环境。</p>
<div class="stats"><span>4 个下载文件</span><span>19 款开发工具</span><span>5 种语言</span><span>亮色与暗色</span></div>
<section id="download"><div class="row"><h2><em>01</em>打开官网就能下载</h2>
<div class="choices" id="device"><button data-image="hero-mac">macOS</button><button data-image="guide-mac">Mac 步骤</button><button data-image="hero-win">Windows</button><button data-image="guide-win">Windows 步骤</button><button data-image="hero-phone">手机</button></div></div>
<p>电脑首屏直接下载，手机先选目标系统。页底常驻三步安装说明。</p>
<figure><a><img id="app-shot" alt="官网首屏"></a></figure></section>
<section id="install"><h2><em>02</em>Mac 拖入应用程序，Windows 双击安装</h2>
<p>Mac 首次安装使用只读 DMG，更新沿用签名 ZIP。Windows 提供当前用户安装向导和完整便携包。</p>
<figure><a href="icon-sizes.png"><img src="icon-sizes.png" alt="墨爪不同尺寸的应用图标" style="max-width:684px;margin:auto"></a><figcaption>同一矢量母图的应用、托盘与更新图标，按常用显示尺寸排版</figcaption></figure>
<div class="two"><figure><a href="dmg-layout-preview.png"><img src="dmg-layout-preview.png" alt="Finder 布局示意"></a><figcaption>按磁盘映像中的图标坐标绘制的布局示意</figcaption></figure>
<figure><div class="os-art"><img src="sidebar.png" alt="安装侧图"><img src="header.png" alt="向导页头"></div><figcaption>Windows 安装向导插图，尚未在 Windows 真机安装</figcaption></figure></div></section>
<section id="grant"><div class="row"><h2><em>03</em>需要跟敲时再授权</h2><div class="choices">
<select aria-label="实拍语言" id="locale"><option value="zh">简体中文</option><option value="zh-TW">繁體中文</option><option value="en">English</option><option value="ja">日本語</option><option value="ko">한국어</option></select>
<button id="day">亮色</button><button id="night">暗色</button></div></div><p>列表里没有墨爪时，点「＋」并按提示验证，将整条提示拖到文件选择器，确认选中墨爪后点「添加」。输入监控开关仍需本人确认。切换语言和外观也会更新下方编程伴侣的实拍。</p>
<div class="two">${stages.map(([id,label])=>'<figure class="permission"><a><img data-file="permissions/'+id+'" alt="'+label+'"></a><figcaption>'+label+'</figcaption></figure>').join('')}</div>
<details><summary>查看初见引导</summary><figure><a href="hello-permission.png"><img src="hello-permission.png" alt="初见入口" loading="lazy"></a></figure></details></section>
<section id="tools"><div class="row"><h2><em>04</em>和多款开发工具一起工作</h2><a href="#grant"><small>切换语言与外观 ↑</small></a></div><p>三个工具、四个匿名会话的模拟任务。打开单项开关后写入个人配置，第一次收到事件才点亮状态。仍在等待确认的任务会继续等你，其他任务的完成提示不会打断它。</p>
<figure><a><img data-file="tools" alt="编程伴侣设置"></a><figcaption>左侧为模拟任务的接入状态，右侧由小剧场按钮独立试看</figcaption></figure></section>
<section id="updates"><h2><em>05</em>软件更新</h2>
<p>为方便对照，以下使用示例版本号和更新日志。点击图片查看原图。</p>
${offers.map(([id,label])=>'<h3>'+label+'</h3><div class="two">'+['light','dark'].map(tone=>{
const src='update-dialog-'+id+'-'+tone+'.png';
return '<figure><a href="'+src+'"><img src="'+src+'" alt="'+label+'"></a></figure>';
}).join('')+'</div>').join('')}</section></main>
<footer><small>墨爪键盘猫 · 本机验收页。截图可离线查看，未接入个人账号或公开发布。</small></footer>
<script>
const by=id=>document.getElementById(id);
function show(img,file){img.src=file+'.png';img.parentElement.href=img.src;}
for(const b of by('device').querySelectorAll('button'))b.onclick=()=>{
  for(const item of by('device').querySelectorAll('button'))item.setAttribute('aria-pressed',item===b);
  show(by('app-shot'),b.dataset.image);
};
by('device').querySelector('button').click();
let dark=matchMedia('(prefers-color-scheme:dark)').matches;
function paint(){
  document.documentElement.toggleAttribute('data-dark',dark);
  by('day').setAttribute('aria-pressed',!dark);by('night').setAttribute('aria-pressed',dark);
  for(const item of document.querySelectorAll('[data-file]'))show(item,item.dataset.file+'-'+by('locale').value+'-'+(dark?'dark':'light'));
}
by('day').onclick=()=>{dark=false;paint()};by('night').onclick=()=>{dark=true;paint()};by('locale').onchange=paint;paint();
</script></html>`;
fs.writeFileSync(path.join(dir,'index.html'),page);
console.log('PASS · 86 local review images and an offline index');
