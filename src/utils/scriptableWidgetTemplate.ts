/**
 * Generates a ready-to-paste iOS Scriptable Widget script pre-filled with the user's
 * personal `widget_sync_code`, Supabase Edge Function URL, and DuoCalendar PWA URL.
 *
 * Displays:
 *   1. Gregorian date + Traditional Chinese Lunar date (syncs with `show_lunar`)
 *   2. Daily mascot illustration (transparent PNG, locally cached with date-rollover invalidation)
 *   3. Daily quote
 *
 * Background color syncs directly with the user's chosen `app_bg_hex` in App Settings.
 * Refresh schedule pins precisely to 00:00:15 local midnight so new-day art rolls over automatically.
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

  return `// 雙人互動年曆 · iOS Scriptable 桌面小工具 (v2.2)
// 呈現：日期＋農曆 ＋ 今日專屬插畫 ＋ 每日語錄（底色與 App 設定背景連動，跨日 00:00 自動重整）
// 選填：長按小工具 → 編輯小工具 → Parameter 可輸入 "dual"、"me" 或 "partner"

const SYNC_CODE = ${JSON.stringify(syncCode)};
const FEED_BASE_URL = ${JSON.stringify(`${cleanSupabaseUrl}/functions/v1/widget-feed`)} + "?code=" + encodeURIComponent(SYNC_CODE);
// 點擊小工具時呼叫的 iOS 捷徑（動作：1. Scriptable「Refresh All Widgets」 2.「前往主畫面」）
// 設好後點一下小工具即可背景重整並自動退回主畫面；若不想綁定捷徑可改為 ""
const TAP_SHORTCUT_NAME = "重整雙人年曆";
const OPEN_SAFARI_ON_TAP = false;
const APP_URL = ${JSON.stringify(cleanAppUrl)};

const fm = FileManager.local();
const cacheDir = fm.joinPath(fm.cacheDirectory(), "duo_calendar_widget");
if (!fm.fileExists(cacheDir)) fm.createDirectory(cacheDir);
const jsonCachePath = fm.joinPath(cacheDir, "snapshot.json");

function getLocalTodayIso(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + d;
}

function computeNextRefreshDate(now = new Date()) {
  // Pin refresh precisely to 00:00:15 local midnight so new-day art & quote flip right after 00:00
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    15
  );
  // Hourly daytime refresh to pick up background color / reroll updates without exhausting iOS daily budget
  const hourlyNext = new Date(now.getTime() + 60 * 60 * 1000);
  return new Date(Math.min(nextMidnight.getTime(), hourlyNext.getTime()));
}

async function fetchSnapshot() {
  const localToday = getLocalTodayIso();
  try {
    // Cache-busting timestamp guarantees fresh data right after midnight rollover
    const req = new Request(FEED_BASE_URL + "&_d=" + localToday + "&_t=" + Date.now());
    req.timeoutInterval = 15;
    req.headers = { "Cache-Control": "no-cache" };
    const data = await req.loadJSON();
    if (data && data.me) {
      fm.writeString(jsonCachePath, JSON.stringify(data));
      return data;
    }
  } catch (e) {
    // Fallback to cached snapshot only when offline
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

function buildDateSubtitle(dateInfo) {
  if (!dateInfo) return "";
  const parts = [];
  if (dateInfo.weekdayZh) parts.push(dateInfo.weekdayZh);
  if (dateInfo.showLunar && dateInfo.lunarText) parts.push(dateInfo.lunarText);
  return parts.join(" · ");
}

async function renderSoloCard(container, card, theme, dateInfo, imgKey, opts) {
  const { imgSize, quoteSize, dateSize, subSize, horizontal, quoteLines, showCardChrome, showName } = opts;
  const img = await loadCachedImage(card.illustrationUrl, imgKey);

  const inkColor = new Color(theme.inkHex || "#1F1F1F");
  const mutedColor = new Color(theme.mutedInkHex || "#6E6A63");
  const dateSub = buildDateSubtitle(dateInfo);

  if (showCardChrome) {
    container.backgroundColor = theme.isDark
      ? new Color("#FFFFFF", 0.08)
      : new Color("#FFFFFF", 0.62);
    container.cornerRadius = 15;
    container.borderWidth = 1;
    container.borderColor = new Color(theme.inkHex || "#1F1F1F", 0.08);
  } else {
    container.backgroundColor = new Color(theme.bgHex || "#F6F3EC");
  }

  if (horizontal) {
    container.layoutHorizontally();
    container.centerAlignContent();
    container.setPadding(10, 14, 10, 14);
    container.spacing = 14;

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

    // Date + Lunar header
    if (dateInfo) {
      const dateRow = rightCol.addStack();
      dateRow.layoutHorizontally();
      dateRow.bottomAlignContent();
      dateRow.spacing = 6;

      const dayTxt = dateRow.addText(dateInfo.monthShort + " " + dateInfo.dayNumber);
      dayTxt.font = Font.boldSystemFont(dateSize);
      dayTxt.textColor = inkColor;

      if (dateSub) {
        const subTxt = dateRow.addText(dateSub);
        subTxt.font = Font.mediumSystemFont(subSize);
        subTxt.textColor = mutedColor;
        subTxt.lineLimit = 1;
        subTxt.minimumScaleFactor = 0.8;
      }
    }

    const quote = rightCol.addText(card.quoteText || "");
    quote.font = Font.regularSystemFont(quoteSize);
    quote.textColor = inkColor;
    quote.lineLimit = quoteLines;
    quote.minimumScaleFactor = 0.78;
    return;
  }

  // Vertical layout (Small solo / Large solo / Dual side-by-side columns)
  container.layoutVertically();
  container.setPadding(8, 9, 8, 9);
  container.spacing = 3;

  // Top header: Date + Lunar (or Name in dual mode)
  const head = container.addStack();
  head.layoutHorizontally();
  head.centerAlignContent();
  head.spacing = 4;

  if (showName) {
    const nameTxt = head.addText(card.name || "我");
    nameTxt.font = Font.semiboldSystemFont(subSize);
    nameTxt.textColor = mutedColor;
    nameTxt.lineLimit = 1;
    head.addSpacer();
    if (dateInfo && dateInfo.showLunar && dateInfo.lunarText) {
      const lunTxt = head.addText(dateInfo.lunarText);
      lunTxt.font = Font.mediumSystemFont(Math.max(9, subSize - 1));
      lunTxt.textColor = mutedColor;
      lunTxt.lineLimit = 1;
    }
  } else if (dateInfo) {
    const dayTxt = head.addText(dateInfo.monthShort + " " + dateInfo.dayNumber);
    dayTxt.font = Font.boldSystemFont(dateSize);
    dayTxt.textColor = inkColor;
    head.addSpacer();
    if (dateSub) {
      const rightMeta = head.addText(dateInfo.showLunar && dateInfo.lunarText ? dateInfo.lunarText : dateInfo.weekdayZh);
      rightMeta.font = Font.mediumSystemFont(subSize);
      rightMeta.textColor = mutedColor;
      rightMeta.lineLimit = 1;
      rightMeta.minimumScaleFactor = 0.8;
    }
  }

  container.addSpacer(2);

  // Center transparent illustration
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
  quote.textColor = inkColor;
  quote.centerAlignText();
  quote.lineLimit = quoteLines;
  quote.minimumScaleFactor = 0.72;
  qRow.addSpacer();
}

async function createWidget() {
  const widget = new ListWidget();
  if (TAP_SHORTCUT_NAME) {
    widget.url = "shortcuts://run-shortcut?name=" + encodeURIComponent(TAP_SHORTCUT_NAME);
  } else if (OPEN_SAFARI_ON_TAP) {
    widget.url = APP_URL;
  }
  widget.refreshAfterDate = computeNextRefreshDate(new Date());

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

  // Always sync Widget background color & ink contrast with user's App Background Color setting
  const appTheme = {
    bgHex: data.appBgHex || "#F6F3EC",
    inkHex: data.appInkHex || "#1F1F1F",
    mutedInkHex: data.appMutedInkHex || "#6E6A63",
    isDark: Boolean(data.appIsDark),
  };
  widget.backgroundColor = new Color(appTheme.bgHex);

  const family = config.widgetFamily || "medium";
  const paramMode = (args.widgetParameter || "").trim().toLowerCase();
  let mode = ["dual", "me", "partner"].includes(paramMode) ? paramMode : (data.viewMode || "dual");
  if (!data.partner) mode = "me";

  const dateInfo = {
    monthShort: data.monthShort || "",
    dayNumber: data.dayNumber || "",
    weekdayZh: data.weekdayZh || "",
    lunarText: data.lunarText || "",
    showLunar: data.showLunar !== false,
  };

  if (family === "small") {
    const card = mode === "partner" && data.partner ? data.partner : data.me;
    const key = mode === "partner" && data.partner ? "partner_" + data.entryDate : "me_" + data.entryDate;
    widget.setPadding(4, 4, 4, 4);
    const box = widget.addStack();
    await renderSoloCard(box, card, appTheme, dateInfo, key, {
      imgSize: 74,
      quoteSize: 11,
      dateSize: 12,
      subSize: 9.5,
      horizontal: false,
      quoteLines: 2,
      showCardChrome: false,
      showName: false,
    });
    return widget;
  }

  if (mode === "dual" && data.partner) {
    widget.setPadding(8, 8, 8, 8);
    widget.spacing = 5;

    // Shared top date + lunar bar across both partner cards
    const topBar = widget.addStack();
    topBar.layoutHorizontally();
    topBar.centerAlignContent();
    topBar.setPadding(0, 4, 0, 4);

    const dateTitle = topBar.addText(dateInfo.monthShort + " " + dateInfo.dayNumber);
    dateTitle.font = Font.boldSystemFont(family === "large" ? 14 : 12);
    dateTitle.textColor = new Color(appTheme.inkHex);

    topBar.addSpacer();

    const dateSub = topBar.addText(buildDateSubtitle(dateInfo));
    dateSub.font = Font.mediumSystemFont(family === "large" ? 11.5 : 10);
    dateSub.textColor = new Color(appTheme.mutedInkHex);

    const row = widget.addStack();
    row.layoutHorizontally();
    row.spacing = 8;

    const isLarge = family === "large";
    const leftCard = row.addStack();
    await renderSoloCard(leftCard, data.me, appTheme, null, "me_" + data.entryDate, {
      imgSize: isLarge ? 124 : 62,
      quoteSize: isLarge ? 13 : 10.5,
      dateSize: 12,
      subSize: isLarge ? 11.5 : 10,
      horizontal: false,
      quoteLines: isLarge ? 4 : 2,
      showCardChrome: true,
      showName: true,
    });

    const rightCard = row.addStack();
    await renderSoloCard(rightCard, data.partner, appTheme, null, "partner_" + data.entryDate, {
      imgSize: isLarge ? 124 : 62,
      quoteSize: isLarge ? 13 : 10.5,
      dateSize: 12,
      subSize: isLarge ? 11.5 : 10,
      horizontal: false,
      quoteLines: isLarge ? 4 : 2,
      showCardChrome: true,
      showName: true,
    });
    return widget;
  }

  // Solo Medium (horizontal) or Large (vertical)
  const card = mode === "partner" && data.partner ? data.partner : data.me;
  const key = mode === "partner" && data.partner ? "partner_" + data.entryDate : "me_" + data.entryDate;
  widget.setPadding(6, 6, 6, 6);
  const box = widget.addStack();
  await renderSoloCard(box, card, appTheme, dateInfo, key, {
    imgSize: family === "large" ? 168 : 112,
    quoteSize: family === "large" ? 15.5 : 14,
    dateSize: family === "large" ? 18 : 15,
    subSize: family === "large" ? 12 : 11,
    horizontal: family === "medium",
    quoteLines: family === "large" ? 4 : 3,
    showCardChrome: false,
    showName: false,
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
