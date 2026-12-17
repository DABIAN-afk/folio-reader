/**
 * 内置体验样本书：《纸页的地图》
 * 帮助用户开箱即体验「固定双页排版」「书口厚度与快翻」「彩色索引贴」「折角」「荧光笔」「全书鸟瞰墙」。
 */

export const SAMPLE_BOOK_ID = 'sample_spatial_memory';

export const SAMPLE_BOOK_ENTRY = {
  id: SAMPLE_BOOK_ID,
  title: '纸页的地图',
  author: '纸页 · Folio 体验样本书',
  format: 'md',
  isSample: true,
  coverHue: '26',
  description: '为什么纸质书读过一遍，就能记得那段话大概在哪一页？',
};

const SVG_BOOK_MAP = `
<figure class="folio-figure">
  <svg viewBox="0 0 380 185" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="双页空间坐标示意图">
    <rect x="8" y="12" width="364" height="162" rx="6" fill="#f7f1e3" stroke="#cbbca4" stroke-width="1.5"/>
    <line x1="190" y1="12" x2="190" y2="174" stroke="#b9a68b" stroke-width="1.5" stroke-dasharray="4 3"/>
    <rect x="28" y="30" width="90" height="8" rx="2" fill="#8b6f4e" opacity="0.7"/>
    <rect x="28" y="48" width="140" height="5" rx="2" fill="#b7a790"/>
    <rect x="28" y="60" width="132" height="5" rx="2" fill="#b7a790"/>
    <rect x="28" y="72" width="144" height="5" rx="2" fill="#b7a790"/>
    <rect x="26" y="90" width="142" height="24" rx="3" fill="#fde047" opacity="0.48"/>
    <rect x="28" y="95" width="136" height="5" rx="2" fill="#6b5235"/>
    <rect x="28" y="105" width="112" height="5" rx="2" fill="#6b5235"/>
    <text x="28" y="138" font-size="10" fill="#7c5d3a" font-family="serif">左页 · 下半区锚点</text>
    <rect x="210" y="32" width="142" height="5" rx="2" fill="#b7a790"/>
    <rect x="210" y="44" width="128" height="5" rx="2" fill="#b7a790"/>
    <rect x="210" y="62" width="142" height="56" rx="4" fill="#ebe1ce" stroke="#c8b597"/>
    <circle cx="255" cy="90" r="14" fill="#c97a54" opacity="0.55"/>
    <polygon points="282,106 306,72 330,106" fill="#5e8a75" opacity="0.55"/>
    <rect x="210" y="130" width="134" height="5" rx="2" fill="#b7a790"/>
    <rect x="210" y="142" width="106" height="5" rx="2" fill="#b7a790"/>
    <polygon points="372,12 350,12 372,34" fill="#dfd2bc" stroke="#b9a68b"/>
    <rect x="372" y="68" width="8" height="26" rx="1.5" fill="#d97757"/>
    <text x="210" y="162" font-size="10" fill="#7c5d3a" font-family="serif">右页 · 插图 + 折角 + 边缘标签</text>
  </svg>
  <figcaption>图 1：大脑以「左右页位置 + 图形轮廓 + 侧边标签」建立立体文本地图</figcaption>
</figure>
`;

const SVG_EDGE_MEMORY = `
<figure class="folio-figure">
  <svg viewBox="0 0 380 155" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="书口厚度与记忆地标示意图">
    <rect x="24" y="32" width="332" height="86" rx="4" fill="#f3ead8" stroke="#bfa98c" stroke-width="1.5"/>
    <g stroke="#d9ccb5" stroke-width="1">
      <line x1="26" y1="44" x2="354" y2="44"/><line x1="26" y1="54" x2="354" y2="54"/>
      <line x1="26" y1="64" x2="354" y2="64"/><line x1="26" y1="74" x2="354" y2="74"/>
      <line x1="26" y1="84" x2="354" y2="84"/><line x1="26" y1="94" x2="354" y2="94"/>
      <line x1="26" y1="104" x2="354" y2="104"/>
    </g>
    <rect x="92" y="32" width="6" height="86" fill="#eab308" opacity="0.55"/>
    <rect x="172" y="32" width="14" height="86" fill="#a87c4f" opacity="0.28"/>
    <rect x="246" y="32" width="6" height="86" fill="#e11d48" opacity="0.45"/>
    <rect x="296" y="18" width="22" height="14" rx="2" fill="#4f7c66"/>
    <rect x="128" y="18" width="22" height="14" rx="2" fill="#d97757"/>
    <text x="66" y="140" font-size="10.5" fill="#6d563c" font-family="serif">高亮色痕</text>
    <text x="152" y="140" font-size="10.5" fill="#6d563c" font-family="serif">常翻热度</text>
    <text x="275" y="140" font-size="10.5" fill="#6d563c" font-family="serif">索引贴签</text>
  </svg>
  <figcaption>图 2：合上书看书口，高亮、常翻磨损与彩色标签共同构成天然索引</figcaption>
</figure>
`;

export const SAMPLE_BOOK_CHAPTERS = [
  {
    id: 'ch-1',
    title: '第一章　为什么我们记得纸页上的位置',
    html: `
      <h1>第一章　为什么我们记得纸页上的位置</h1>
      <p>读完一本纸质书的几周后，你可能早忘了某句话的确切页码，甚至记不清它出自哪一章。但奇妙的是，当你突然想回查那个观点，脑海里会浮现出一幅清晰的画面：「那段话在全书靠前三分之一的地方，摊开后的左页下半部分，上面还有一小段斜体引文。」</p>
      <p>于是你拿起书，大拇指抵住书口「哗啦啦」翻过去。纸页在眼前飞速闪过，你并没有逐字阅读，却在不到三秒内骤然停手——眼睛凭着段落的长短节奏、插图的位置、以及角落里微微泛黄的折痕，一眼认出了那一页。</p>
      <blockquote>大脑天生擅长记忆「空间地形」，而不是抽象的百分比进度条。当我们读纸质书时，海马体会顺手把文字内容锚定在纸张的物理坐标上。</blockquote>
      <p>认知心理学家把这种能力称为<strong>文本的认知地图（Cognitive Map of Text）</strong>。对大脑而言，一本书不只是一条线性的字符流，而是一座有楼层、有房间、有走廊转角的建筑。每一个摊开的双页对开面，都是一间格局固定的屋子。</p>
      <p>然而，当阅读迁移到电脑屏幕上，这座建筑被悄悄拆除了。窗口拉宽一点，文字重新折行；字号放大两号，原本在左页顶端的结论漂移到了三页之后；如果采用无限下拉的滚动条，更是连「页」的边界都消失殆尽，只剩下一条毫无地形特征的灰白色河流。</p>
      <p>这就是为什么在电脑上看完一本书后，明明觉得「我肯定读过这个概念」，却怎么也想不起它藏在哪里，只能依赖 Ctrl+F 搜索精确关键词。可一旦记不起当时的确切措辞，搜索便无从下手。</p>
      ${SVG_BOOK_MAP}
      <p>《纸页 · Folio》正是为了在电脑上重建这座「纸质书的记忆宫殿」而设计。接下来几章，会带你认识本软件的核心机制，你也可以直接在这些页面上尝试划线、折角、贴索引签，或者按键盘 <code>G</code> 键鸟瞰整本书的版面地形。</p>
    `,
  },
  {
    id: 'ch-2',
    title: '第二章　锁定版式：让每个字住进固定坐标',
    html: `
      <h1>第二章　锁定版式：让每个字住进固定坐标</h1>
      <p>重建空间记忆的第一条铁律非常简单，却几乎被所有现代电子书阅读器忽略：<strong>一旦一本书定版开始阅读，它的分页与每行文字的相对坐标就绝不应该再随窗口变化而改变。</strong></p>
      <p>试着现在拖动缩小或拉大你的浏览器窗口。你会发现，摊开的双页书本像是一本被镜头拉远或拉近的真实实体书——整页纸按比例缩放，但「左页第二段末尾的那几个字」永远留在左页第二段末尾，页码纹丝不动。</p>
      <h2>版次的概念</h2>
      <p>实体书在印刷厂开印前，会确定纸张开本（口袋本、经典 32 开、大 16 开）、字号与行距。一旦付印，这本书的版次便尘埃落定。你的每一次翻阅、每一次视线落点，都在不断强化大脑对同一套版面的空间印象。</p>
      <ul>
        <li><strong>经典双页摊开</strong>：左偶数页、右奇数页，与翻开实体书的左右手视野完全一致，利用「左页 vs 右页」这一强力的空间线索把回忆范围直接减半。</li>
        <li><strong>比例缩放而非重排</strong>：半屏对照做笔记时缩小书页，全屏沉浸阅读时放大书页，绝不破坏已建立的记忆地标。</li>
        <li><strong>审慎的「解锁重排」</strong>：当然，开读之前你仍可以在顶部栏点击版式锁，为一本新书挑选最舒适的字体、字号和开本；一旦定版锁定，系统便会为你守护这份版面坐标。</li>
      </ul>
      <blockquote>如果今天文字在左页上方，明天换了窗口大小就跑到右页底部，大脑刚刚建立的微弱空间索引就会立刻失效。</blockquote>
      <p>对于 PDF 文件，本身就是天然固定版式，软件会自动贴合 PDF 原本的纸张纵横比进行高清双页渲染，同时同样支持折角、彩色侧边标签、页边批注与全书缩略图墙。</p>
    `,
  },
  {
    id: 'ch-3',
    title: '第三章　书口厚度、折角与彩色索引贴',
    html: `
      <h1>第三章　书口厚度、折角与彩色索引贴</h1>
      <p>请把视线移向眼前摊开书页的最左侧和最右侧——那里不是一条冰冷的细滚动条，而是由层层纸页叠成的<strong>动态书口（Page Edge）</strong>。</p>
      <p>刚翻开一本书时，右侧书口厚实饱满，左侧轻薄如蝉翼；随着你一章章向后推进，厚度像沙漏一样自然地从右侧流向左侧。你甚至不需要看页码数字，眼角余光就能感知到自己身处全书的「前四分之一」还是「尾声将近」。</p>
      <h2>把记忆投影到书页侧边</h2>
      <p>真正爱看实体书的人，书的侧面往往写满了故事：夹着几张不同颜色的便利贴，几处重要页面被轻轻折了角，常翻的章节纸边微微变深，荧光笔画过的地方隐约在书口透出淡淡的色痕。</p>
      ${SVG_EDGE_MEMORY}
      <p>在这本体验书里，我们已经为你预留了几个物理地标，你可以现在就试试看：</p>
      <ol>
        <li><strong>折角（Dog-ear）</strong>：把鼠标移到左页左上角或右页右上角，纸角会轻轻翘起，点击即可折下或展平一个立体折角。</li>
        <li><strong>彩色边缘索引贴（Sticky Tabs）</strong>：点击顶部「贴索引签」，选择颜色、写下两三个字的短标签（如「核心观点」「金句」「公式」），它就会像真实便利贴一样从书页外缘探出头来。无论你翻到全书哪一页，点击探出的彩色贴签都能瞬间翻回。</li>
        <li><strong>拇指快翻（Thumb-Riffle）</strong>：将鼠标移动到左右两侧的书口厚度条上轻轻滑动或按住拖动——你会看到一个悬浮的微型书页预览卡片，展示每一页真实的排版轮廓、高亮色块和标签。松手即翻到那一页，就像用拇指「哗啦啦」快速扫页一样直觉。</li>
      </ol>
      <p>这种设计把「找内容」从费力的文字回忆，变成了轻松的视觉与位置直觉。</p>
    `,
  },
  {
    id: 'ch-4',
    title: '第四章　荧光笔、页边批注与翻阅留痕',
    html: `
      <h1>第四章　荧光笔、页边批注与翻阅留痕</h1>
      <p>空白的书页像一片无边雪原，容易让人迷失方向；而划过的一道浅黄荧光笔、页边随手写下的一句感悟，就是雪原上醒目的路标。</p>
      <p>现在就试着用鼠标拖选本页的任意一句话——选区上方会浮现一支轻巧的标注工具条。你可以用四种柔和的纸面色（琥珀黄、樱花粉、薄荷绿、雾霾蓝）为文字高亮，也可以直接点击「页边批注」，在纸页外侧留白处钉下一张随手记。</p>
      <h2>会「变旧」的电子书页</h2>
      <p>纸质书还有一个迷人的副产品：<strong>使用磨损（Patina）</strong>。整本书里你反复研读、停留最久的那十几页，纸边总会留下淡淡的手泽与微痕。下次拿起书，不需要刻意寻找，书脊常常会自然地在那些常翻页处微微展开。</p>
      <blockquote>记忆不是一次性的刻录，而是反复回访踩出来的小路。</blockquote>
      <p>《纸页 · Folio》会在后台静静记录你在每一页停留的时间与回看次数（全部只保存在你的本地硬盘，不上传任何服务器）。停留越久、回访越多的页面，会在书口边缘与鸟瞰墙中留下温润的「阅读热度印记」。几周后重读一本书时，那些曾经打动过你的黄金段落会自己浮现出来。</p>
      <p>你还可以随时点击右上角的目录与笔记抽屉，按颜色或章节汇总查看所有高亮、折角、索引贴与页边批注——每一条记录都忠实标注着它所在的精确页码与左右页方位。</p>
    `,
  },
  {
    id: 'ch-5',
    title: '第五章　全书版面鸟瞰墙：一秒凭印象找回',
    html: `
      <h1>第五章　全书版面鸟瞰墙：一秒凭印象找回</h1>
      <p>如果说「双页固定排版」是为了在阅读时种下空间记忆，那么<strong>全书版面鸟瞰墙（Spatial Overview）</strong>就是为了在需要回看时，把这份记忆瞬间唤醒。</p>
      <p>按下键盘上的 <code>G</code> 键，或者点击顶部工具栏的「全书鸟瞰」，眼前的双页书会平滑退远，整本书所有页面按照真实对开顺序铺展在一面宏阔的纸页墙上。</p>
      <h2>为什么缩略轮廓比目录更好用？</h2>
      <p>传统目录只有冷冰冰的章节标题，但我们脑海里记住的往往是视觉形态：「那一页有一张插图」「那一页在章节末尾，下面空了一大半」「那一页中部有两块亮黄色高亮，旁边贴着珊瑚红标签」。</p>
      <ul>
        <li><strong>真实版面轮廓</strong>：每一张微型页卡都不是千篇一律的方块，而是按真实排版比例还原的标题条、段落长短、引文块与插图框（PDF 书籍则会直接展示真实的页面缩略图）。</li>
        <li><strong>立体记忆叠加</strong>：你在书上留下的每一处荧光笔、每一个折角、每一张彩色贴签、以及阅读热度条，都会按真实相对位置映射在缩略页卡上。</li>
        <li><strong>可视化筛选与全文搜索</strong>：在鸟瞰墙顶部，你可以一键只看「有高亮/批注的页」「折角与贴签页」或「常翻热点页」；输入模糊关键词搜索时，命中页面会在墙上高亮亮起，让你既能看清上下文分布，又能一键直达。</li>
      </ul>
      <p>回到书架，将你电脑里收藏的 <strong>EPUB、PDF、TXT 或 Markdown</strong> 书籍直接拖进窗口，试试看用纸质书的方式重新阅读它们吧。</p>
    `,
  },
];

export function createDefaultSampleMeta() {
  const now = Date.now();
  return {
    id: SAMPLE_BOOK_ID,
    title: SAMPLE_BOOK_ENTRY.title,
    author: SAMPLE_BOOK_ENTRY.author,
    format: 'md',
    isSample: true,
    coverHue: '26',
    createdAt: now,
    lastOpenedAt: now,
    currentPage: 1,
    totalPages: 0,
    layoutLocked: true,
    layout: {
      preset: 'classic',
      pageWidth: 480,
      pageHeight: 660,
      fontSize: 16,
      lineHeight: 1.85,
      fontFamily: 'yahei',
    },
    dogEars: [3],
    stickyTabs: [
      {
        id: 'tab_demo_1',
        page: 1,
        label: '空间记忆',
        color: 'coral',
        yRatio: 0.22,
      },
      {
        id: 'tab_demo_2',
        page: 5,
        label: '书口快翻',
        color: 'sage',
        yRatio: 0.46,
      },
    ],
    highlights: [
      {
        id: 'hl_demo_1',
        chapterIndex: 0,
        start: 162,
        end: 215,
        text: '大脑天生擅长记忆「空间地形」，而不是抽象的百分比进度条。当我们读纸质书时，海马体会顺手把文字内容锚定在纸张的物理坐标上。',
        color: 'yellow',
        page: 1,
        yRatio: 0.56,
        createdAt: now,
      },
      {
        id: 'hl_demo_2',
        chapterIndex: 1,
        start: 41,
        end: 87,
        text: '一旦一本书定版开始阅读，它的分页与每行文字的相对坐标就绝不应该再随窗口变化而改变。',
        color: 'mint',
        page: 3,
        yRatio: 0.28,
        createdAt: now,
      },
    ],
    marginNotes: [
      {
        id: 'note_demo_1',
        page: 1,
        yRatio: 0.54,
        side: 'right',
        text: '这正是我看电子书总记不住位置的根本原因！',
        color: 'yellow',
        highlightId: 'hl_demo_1',
        createdAt: now,
      },
    ],
    pageHeat: {
      1: { seconds: 48, visits: 3 },
      2: { seconds: 26, visits: 2 },
      3: { seconds: 64, visits: 4 },
      5: { seconds: 35, visits: 2 },
    },
  };
}
