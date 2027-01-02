// بيئة الاختبار lab5 (الجوالات الخمسة) حُذفت نهائياً بأمر المالك 2027-01-02.
// تبقى هذه الدوال مطفأة فقط لأن ملفات أخرى تسأل «هل هذا طلب مختبر؟»: الجواب دائماً لا.
module.exports = {
  isLabReq: () => false,
  isLabShop: () => false,
  labShop: () => null,
  labSupId: () => '\u0000lab-removed',
  autoOk: () => true,
  LAB_H: [2 / 60, 4 / 60],
};
