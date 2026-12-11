إضافة استرداد الأكواد لموقع GEDR CLAN

المحتويات:
- index.html: نسخة الموقع المعدلة.
- functions/: وظائف Firebase الآمنة لإنشاء الأكواد واستردادها وإدارتها.

مهم قبل تشغيل الميزة:
1) ضع index.html مكان الملف الحالي في مشروع الموقع.
2) افتح مشروع Firebase نفسه (gedr-clan) وثبّت Firebase CLI وسجّل الدخول.
3) من مجلد المشروع الذي يحتوي firebase.json، انسخ مجلد functions المرفق إليه.
4) نفّذ من جذر مشروع Firebase:
   firebase init functions
   (اختر JavaScript وNode.js 20، ولا تستبدل ملفاتك الموجودة إن كان لديك Functions مسبقاً.)
   ثم ضع محتوى functions/index.js وfunctions/package.json المرفقين في مجلد functions.
   cd functions && npm install && cd ..
   firebase deploy --only functions:createRedeemCode,functions:redeemCode,functions:manageRedeemCode
5) في Firestore Rules أضف القاعدة التالية داخل match /databases/{database}/documents مع دمجها مع قواعدك الحالية، ولا تستبدل قواعد الموقع كلها:

match /redeem_codes/{codeId} {
  allow read: if request.auth != null
    && request.auth.token.email != null
    && request.auth.token.email.lower() == 'gedrgeut01@gmail.com';
  allow write: if false;
  match /redemptions/{userId} {
    allow read, write: if false;
  }
}

ملاحظات:
- عمليات الإنشاء والاسترداد والحدود تنفذ على الخادم داخل معاملات Firestore، ولا يعتمد حد الاستخدام على جهاز العضو.
- كل حساب Google يستطيع استرداد الكود مرة واحدة فقط. إذا أعيد نشر الكود، يُصفّر العداد وتُمحى سجلات الاسترداد السابقة ليصبح قابلاً للاسترداد مجدداً.
- الأكواد غير حساسة لحالة الأحرف (GEDR2026 وgedr2026 يعاملان ككود واحد).
- حساب المطور المصرح له هو البريد الموجود حالياً في كود الموقع: gedrgeut01@gmail.com.
- هذه الحزمة لا تستطيع نشر Cloud Functions أو تعديل قواعد Firebase في حسابك تلقائياً؛ يجب تنفيذ خطوات النشر أعلاه حتى تعمل الميزة فعلياً.
