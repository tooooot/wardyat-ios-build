// نقاط ربط خفيفة تتيح للوحدات الصغيرة تنظيف ذاكرة الخادم دون استيراده دائرياً
const fns = [];
module.exports = { onForget: (f) => fns.push(f), forget: (id) => fns.forEach((f) => f(id)) };
