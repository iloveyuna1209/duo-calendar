/**
 * Generates a ready-to-paste iOS Scriptable Widget script pre-filled with the user's
 * personal `widget_sync_code`, Supabase Edge Function URL, and DuoCalendar PWA URL.
 *
 * Displays strictly:
 *   1. Daily mascot illustration (transparent PNG, locally cached for offline resilience)
 *   2. Daily quote
 *   3. Live status pill (self / partner)
 *
 * Supports Small, Medium (dual side-by-side or solo horizontal), and Large iOS widgets.
 * Optional iOS Widget Parameter: "dual" | "me" | "partner"
 */
export function buildScriptableWidgetCode(params: {
  syncCode: string;
  supabaseUrl: string;
  appUrl: string;
}): string {
  const { syncCode, supabaseUrl, appUrl } = params;
  const cleanSupabaseUrl = supabaseUrl.replace(/\/+$/, '');
  const cleanAppUrl = appUrl.replace(/\/+$/, '');

  return `// 雙人互動年曆 · iOS Scriptable 桌面小工具
// 只呈現：今日專屬插畫 ＋ 每日語錄 ＋ 即時狀態
// 選填：長按小工具 → 編輯小工具 → Parameter 可輸入 "dual"、"me" 或 "partner"

const SYNC_CODE = ${JSON.stringify(syncCode)};
const FEED_URL = ${JSON.stringify(`${cleanSupabaseUrl}/functions/v1/widget-feed`)} + "?code=" + encodeURIComponent(SYNC_CODE);
const APP_URL = ${JSON.stringify(cleanAppUrl)};

const fm = FileManager.local();
const cacheDir = fm.joinPath(fm.cacheDirectory(), "duo_calendar_widget");
if (!fm.fileExists(cacheDir)) fm.createDirectory(cacheDir);
const jsonCachePath = fm.joinPath(cacheDir, "snapshot.json");

async function fetchSnapshot() {
  try {
    const req = new Request(FEED_URL);
    req.timeoutInterval = 15;
    const data = await req.loadJSON();
    if (data && data.me) {
      fm.writeString(jsonCachePath, JSON.stringify(data));
      return data;
    }
  } catch (e) {
    // Fallback to last cached snapshot when offline
  }
  if (fm.fileExists(jsonCachePath)) {
    try {
      return JSON.parse(fm.readString(jsonCachePath));
    } catch (_) {}
  }
  return null;
}

async function loadCachedImage(url, cacheKey) {
  if (!url) return null;
  const imgPath = fm.joinPath(cacheDir, cacheKey + ".png");
  const metaPath = fm.joinPath(cacheDir, cacheKey + ".url");
  try {
    const prevUrl = fm.fileExists(metaPath) ? fm.readString(metaPath) : "";
    // Signed URL path before ?token= changes whenever a new day's PNG is generated
    const stableId = url.split("?")[0];
    if (prevUrl === stableId && fm.fileExists(imgPath)) {
      return fm.readImage(imgPath);
    }
    const req = new Request(url);
    req.timeoutInterval = 15;
    const img = await req.loadImage();
    if (img) {
      fm.writeImage(imgPath, img);
      fm.writeString(metaPath, stableId);
      return img;
    }
  } catch (_) {
    if (fm.fileExists(imgPath)) return fm.readImage(imgPath);
  }
  return null;
}

function addStatusBadge(parent, label, dotHex, inkHex, fontSize) {
  const pill = parent.addStack();
  pill.layoutHorizontally();
  pill.centerAlignContent();
  pill.spacing = 4;
  pill.setPadding(2, 7, 2, 7);
  pill.cornerRadius = 999;
  pill.backgroundColor = new Color(inkHex, 0.08);

  const dot = pill.addText("●");
  dot.font = Font.systemFont(Math.max(6, fontSize - 3));
  dot.textColor = new Color(dotHex || "#4E9F6E");

  const txt = pill.addText(label || "有空");
  txt.font = Font.mediumSystemFont(fontSize);
  txt.textColor = new Color(inkHex, 0.9);
  txt.lineLimit = 1;
}

async function renderSoloCard(container, card, dateInfo, imgKey, opts) {
  const { imgSize, quoteSize, nameSize, horizontal, quoteLines } = opts;
  const img = await loadCachedImage(card.illustrationUrl, imgKey);

  container.backgroundColor = new Color(card.bgHex || "#FDFCF9");
  container.cornerRadius = 16;
  container.borderWidth = 1;
  container.borderColor = new Color(card.inkHex || "#1F1F1F", 0.08);

  if (horizontal) {
    container.layoutHorizontally();
    container.centerAlignContent();
    container.setPadding(10, 12, 10, 12);
    container.spacing = 12;

    const leftCol = container.addStack();
    leftCol.layoutVertically();
    leftCol.centerAlignContent();
    if (img) {
      const iv = leftCol.addImage(img);
      iv.imageSize = new Size(imgSize, imgSize);
      iv.contentMode = "aspectFit";
    }

    const rightCol = container.addStack();
    rightCol.layoutVertically();
    rightCol.spacing = 6;

    const topRow = rightCol.addStack();
    topRow.layoutHorizontally();
    topRow.centerAlignContent();
    topRow.spacing = 6;

    const nameTxt = topRow.addText(card.name || "我");
    nameTxt.font = Font.semiboldSystemFont(nameSize);
    nameTxt.textColor = new Color(card.inkHex || "#1F1F1F");
    nameTxt.lineLimit = 1;

    addStatusBadge(topRow, card.statusLabel, card.statusColorHex, card.inkHex || "#1F1F1F", nameSize - 1);

    const quote = rightCol.addText(card.quoteText || "");
    quote.font = Font.regularSystemFont(quoteSize);
    quote.textColor = new Color(card.inkHex || "#1F1F1F");
    quote.lineLimit = quoteLines;
    quote.minimumScaleFactor = 0.78;

    if (dateInfo) {
      const meta = rightCol.addText(dateInfo.monthShort + " " + dateInfo.dayNumber + " · " + dateInfo.weekdayZh);
      meta.font = Font.mediumSystemFont(10);
      meta.textColor = new Color(card.mutedInkHex || "#6E6A63");
    }
    return;
  }

  container.layoutVertically();
  container.setPadding(8, 9, 8, 9);
  container.spacing = 4;

  // Top bar: Name + Status Pill
  const head = container.addStack();
  head.layoutHorizontally();
  head.centerAlignContent();
  head.spacing = 4;

  const nameTxt = head.addText(card.name || "我");
  nameTxt.font = Font.semiboldSystemFont(nameSize);
  nameTxt.textColor = new Color(card.inkHex || "#1F1F1F");
  nameTxt.lineLimit = 1;

  head.addSpacer();
  addStatusBadge(head, card.statusLabel, card.statusColorHex, card.inkHex || "#1F1F1F", Math.max(9, nameSize - 1));

  container.addSpacer(2);

  // Center illustration
  const imgRow = container.addStack();
  imgRow.layoutHorizontally();
  imgRow.addSpacer();
  if (img) {
    const iv = imgRow.addImage(img);
    iv.imageSize = new Size(imgSize, imgSize);
    iv.contentMode = "aspectFit";
  }
  imgRow.addSpacer();

  container.addSpacer(2);

  // Bottom quote
  const qRow = container.addStack();
  qRow.layoutHorizontally();
  qRow.addSpacer();
  const quote = qRow.addText(card.quoteText || "");
  quote.font = Font.regularSystemFont(quoteSize);
  quote.textColor = new Color(card.inkHex || "#1F1F1F");
  quote.centerAlignText();
  quote.lineLimit = quoteLines;
  quote.minimumScaleFactor = 0.72;
  qRow.addSpacer();
}

async function createWidget() {
  const widget = new ListWidget();
  widget.url = APP_URL;
  widget.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);

  const data = await fetchSnapshot();
  if (!data || !data.me) {
    widget.backgroundColor = new Color("#F6F3EC");
    widget.setPadding(14, 14, 14, 14);
    const err = widget.addText("雙人互動年曆\\n請檢查同步碼或網路連線");
    err.font = Font.mediumSystemFont(13);
    err.textColor = new Color("#6E6A63");
    err.centerAlignText();
    return widget;
  }

  const family = config.widgetFamily || "medium";
  const paramMode = (args.widgetParameter || "").trim().toLowerCase();
  let mode = ["dual", "me", "partner"].includes(paramMode) ? paramMode : (data.viewMode || "dual");
  if (!data.partner) mode = "me";

  const dateInfo = {
    monthShort: data.monthShort || "",
    dayNumber: data.dayNumber || "",
    weekdayZh: data.weekdayZh || "",
  };

  if (family === "small") {
    const card = mode === "partner" && data.partner ? data.partner : data.me;
    const key = mode === "partner" && data.partner ? "partner_" + data.entryDate : "me_" + data.entryDate;
    widget.backgroundColor = new Color(card.bgHex || "#FDFCF9");
    widget.setPadding(4, 4, 4, 4);
    const box = widget.addStack();
    box.size = new Size(0, 0);
    await renderSoloCard(box, card, dateInfo, key, {
      imgSize: 74,
      quoteSize: 11,
      nameSize: 11,
      horizontal: false,
      quoteLines: 2,
    });
    return widget;
  }

  if (mode === "dual" && data.partner) {
    widget.backgroundColor = new Color(data.appBgHex || "#F6F3EC");
    widget.setPadding(8, 8, 8, 8);
    const row = widget.addStack();
    row.layoutHorizontally();
    row.spacing = 8;

    const isLarge = family === "large";
    const leftCard = row.addStack();
    await renderSoloCard(leftCard, data.me, null, "me_" + data.entryDate, {
      imgSize: isLarge ? 132 : 70,
      quoteSize: isLarge ? 13 : 10.5,
      nameSize: isLarge ? 12 : 10.5,
      horizontal: false,
      quoteLines: isLarge ? 4 : 2,
    });

    const rightCard = row.addStack();
    await renderSoloCard(rightCard, data.partner, null, "partner_" + data.entryDate, {
      imgSize: isLarge ? 132 : 70,
      quoteSize: isLarge ? 13 : 10.5,
      nameSize: isLarge ? 12 : 10.5,
      horizontal: false,
      quoteLines: isLarge ? 4 : 2,
    });
    return widget;
  }

  // Solo medium or large
  const card = mode === "partner" && data.partner ? data.partner : data.me;
  const key = mode === "partner" && data.partner ? "partner_" + data.entryDate : "me_" + data.entryDate;
  widget.backgroundColor = new Color(card.bgHex || "#FDFCF9");
  widget.setPadding(6, 6, 6, 6);
  const box = widget.addStack();
  await renderSoloCard(box, card, dateInfo, key, {
    imgSize: family === "large" ? 168 : 108,
    quoteSize: family === "large" ? 15 : 13.5,
    nameSize: family === "large" ? 14 : 13,
    horizontal: family === "medium",
    quoteLines: family === "large" ? 4 : 3,
  });
  return widget;
}

const widget = await createWidget();
if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentMedium();
}
Script.complete();
`;
}
