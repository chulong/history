const history = require('../../data/history');

function normalizeItem(item, type) {
  if (!item) return null;
  if (type === 'events') return item;
  const title = item.name || item.title || '历史线索';
  return {
    ...item,
    title,
    year: item.period || item.year || '',
    period: item.period || item.year || '',
    dates: item.period || item.year || '',
    summary: item.summary || item.takeaway || '把内容放回具体时代，继续沿着历史线索阅读。',
    takeaway: item.takeaway || ''
  };
}

function wrapText(text, fontSize, maxWidth, maxLines) {
  const lines = [];
  let line = '';
  let width = 0;
  Array.from(String(text || '')).forEach((character) => {
    const characterWidth = /[\u0000-\u00ff]/.test(character) ? fontSize * 0.56 : fontSize;
    if (line && width + characterWidth > maxWidth) {
      lines.push(line);
      line = character;
      width = characterWidth;
    } else {
      line += character;
      width += characterWidth;
    }
  });
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const clipped = lines.slice(0, maxLines);
  clipped[maxLines - 1] = `${Array.from(clipped[maxLines - 1]).slice(0, -1).join('')}…`;
  return clipped;
}

function drawWrappedText(context, text, x, y, width, fontSize, lineHeight, maxLines, color) {
  context.setFontSize(fontSize);
  context.setFillStyle(color);
  wrapText(text, fontSize, width, maxLines).forEach((line, index) => {
    context.fillText(line, x, y + index * lineHeight);
  });
  return wrapText(text, fontSize, width, maxLines).length * lineHeight;
}

Page({
  data: {
    item: null,
    itemType: 'events',
    cardSummary: '',
    posterWidth: 320,
    posterHeight: 454,
    posterPath: '',
    saving: false
  },

  onLoad(options) {
    const type = options.type || 'events';
    const source = type === 'events' ? history.findEvent(options.id) : history.findCatalogItem(type, options.id);
    const item = normalizeItem(source, type);
    if (!item) {
      wx.showToast({ title: '暂时找不到这条内容', icon: 'none' });
      return;
    }
    const windowWidth = wx.getWindowInfo().windowWidth;
    const posterWidth = Math.min(420, Math.max(260, windowWidth - 56));
    const posterHeight = Math.round(posterWidth * 1.42);
    this.setData({
      item,
      itemType: type,
      cardSummary: item.summary || item.takeaway || '',
      posterWidth,
      posterHeight
    });
    wx.setNavigationBarTitle({ title: '历史分享卡' });
  },

  onReady() {
    this.createPoster();
  },

  onShareAppMessage() {
    const item = this.data.item || {};
    const year = item.year || item.period || '历史线索';
    const result = {
      title: `${year} · ${item.title || '历史快照'} · 历史刻度`,
      path: `/pages/share/share?id=${item.id}&type=${this.data.itemType}`
    };
    if (this.data.posterPath) result.imageUrl = this.data.posterPath;
    return result;
  },

  createPoster(onReady) {
    const item = this.data.item;
    if (!item) return;
    const width = this.data.posterWidth;
    const height = this.data.posterHeight;
    const context = wx.createCanvasContext('historyPoster', this);
    context.setFillStyle('#0b121b');
    context.fillRect(0, 0, width, height);
    context.setFillStyle('#121e29');
    context.fillRect(12, 12, width - 24, height - 24);
    context.setStrokeStyle('#344b52');
    context.setLineWidth(1);
    context.strokeRect(12, 12, width - 24, height - 24);

    context.setFillStyle('#86d5d1');
    context.setFontSize(12);
    context.fillText('SHI XU  ·  HISTORY IN TIME', 30, 45);
    context.setFillStyle('#aab9ba');
    context.setFontSize(11);
    context.fillText(item.period || '历史线索', 30, 78);
    context.setFillStyle('#e2c17b');
    context.setFontSize(25);
    context.fillText(item.year || item.period || '历史线索', 30, 117);

    context.setStrokeStyle('#477c7a');
    context.setLineWidth(2);
    context.beginPath();
    context.moveTo(34, 139);
    context.lineTo(34, 176);
    context.stroke();
    context.setFillStyle('#e0bb73');
    context.beginPath();
    context.arc(34, 158, 5, 0, Math.PI * 2);
    context.fill();
    context.setFillStyle('#9fb4b3');
    context.setFontSize(11);
    context.fillText(item.dates || item.year || '', 49, 162);

    const textWidth = width - 60;
    const titleHeight = drawWrappedText(context, item.title, 30, 207, textWidth, 22, 29, 3, '#f1f2ed');
    const summaryStart = 224 + titleHeight;
    drawWrappedText(context, this.data.cardSummary, 30, summaryStart, textWidth, 13, 18, 2, '#c0cbd0');

    const sequenceY = height - 76;
    context.setStrokeStyle('#2f454b');
    context.beginPath();
    context.moveTo(30, sequenceY - 21);
    context.lineTo(width - 30, sequenceY - 21);
    context.stroke();
    context.setFillStyle('#92c7c2');
    context.setFontSize(12);
    context.fillText('背景     ›     变化     ›     影响', 30, sequenceY);
    context.setFillStyle('#e0bb73');
    context.setFontSize(11);
    context.fillText('用一把刻度     ·     量两千年', 30, height - 35);

    context.draw(false, () => {
      wx.canvasToTempFilePath({
        canvasId: 'historyPoster',
        x: 0,
        y: 0,
        width,
        height,
        destWidth: width * 2,
        destHeight: height * 2,
        fileType: 'png',
        success: (result) => {
          this.setData({ posterPath: result.tempFilePath });
          if (typeof onReady === 'function') onReady(result.tempFilePath);
        },
        fail: () => {
          if (typeof onReady === 'function') onReady('');
        }
      }, this);
    });
  },

  savePoster() {
    if (this.data.saving) return;
    this.setData({ saving: true });
    if (this.data.posterPath) {
      this.saveToAlbum(this.data.posterPath);
      return;
    }
    this.createPoster((filePath) => {
      if (!filePath) {
        this.setData({ saving: false });
        wx.showToast({ title: '图片生成失败，请重试', icon: 'none' });
        return;
      }
      this.saveToAlbum(filePath);
    });
  },

  saveToAlbum(filePath) {
    wx.saveImageToPhotosAlbum({
      filePath,
      success: () => wx.showToast({ title: '已保存到相册', icon: 'success' }),
      fail: (error) => {
        const denied = /auth deny|authorize/i.test((error && error.errMsg) || '');
        if (denied) {
          wx.showModal({
            title: '需要相册权限',
            content: '允许保存图片后，年代卡才能写入系统相册。',
            confirmText: '去设置',
            success: (result) => { if (result.confirm) wx.openSetting(); }
          });
        } else {
          wx.showToast({ title: '保存失败，请稍后重试', icon: 'none' });
        }
      },
      complete: () => this.setData({ saving: false })
    });
  }
});
