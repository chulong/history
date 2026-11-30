const legal = require('../../data/legal');

Page({
  data: {
    title: '',
    type: 'about',
    updated: '',
    sections: []
  },

  onLoad(options) {
    const type = (options && options.type) || 'about';
    const doc = legal.get(type);
    this.setData({ type, title: doc.title, updated: doc.updated, sections: doc.sections });
    wx.setNavigationBarTitle({ title: doc.title });
  },

  onShareAppMessage() {
    return { title: '历史刻度 · ' + this.data.title, path: '/pages/doc/doc?type=' + this.data.type };
  }
});
