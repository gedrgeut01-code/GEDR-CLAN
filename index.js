const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue, Timestamp } = require('firebase-admin/firestore');
const crypto = require('crypto');

initializeApp();
const db = getFirestore();
const ADMIN_EMAIL = 'gedrgeut01@gmail.com';
const codes = db.collection('redeem_codes');

function requireUser(request) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'يجب تسجيل الدخول أولاً.');
  return request.auth.uid;
}
function requireAdmin(request) {
  const uid = requireUser(request);
  const email = String(request.auth.token.email || '').toLowerCase();
  if (email !== ADMIN_EMAIL) throw new HttpsError('permission-denied', 'غير مصرح.');
  return uid;
}
function normalizeCode(value) {
  const code = String(value || '').trim().toUpperCase();
  if (!code || code.length > 20) throw new HttpsError('invalid-argument', 'كود غير صالح.');
  return code;
}
function codeId(code) { return crypto.createHash('sha256').update(code).digest('hex'); }

exports.createRedeemCode = onCall(async (request) => {
  const uid = requireAdmin(request);
  const code = normalizeCode(request.data?.code);
  const content = String(request.data?.content || '').trim();
  const limit = Number(request.data?.limit);
  if (!content || content.length > 1000 || ![0,1,5,10,15,20,30,40,50].includes(limit)) {
    throw new HttpsError('invalid-argument', 'تحقق من المحتوى وحد الاستخدامات.');
  }
  const ref = codes.doc(codeId(code));
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) throw new HttpsError('already-exists', 'الكود موجود مسبقاً.');
    tx.create(ref, { code, content, limit, used: 0, generation: 0, status: 'active', createdBy: uid, createdAt: FieldValue.serverTimestamp() });
  });
  return { success: true };
});

exports.redeemCode = onCall(async (request) => {
  const uid = requireUser(request);
  const code = normalizeCode(request.data?.code);
  const ref = codes.doc(codeId(code));
  let content = '';
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'الكود غير موجود.');
    const data = snap.data();
    if (data.status !== 'active') throw new HttpsError('failed-precondition', 'الكود متوقف.');
    if (data.limit !== 0 && Number(data.used || 0) >= Number(data.limit)) throw new HttpsError('resource-exhausted', 'انتهت الاستخدامات.');
    const generation = Number(data.generation || 0);
    const redemptionRef = ref.collection('redemptions').doc(`${generation}_${uid}`);
    const redemption = await tx.get(redemptionRef);
    if (redemption.exists) throw new HttpsError('already-exists', 'سبق استرداد هذا الكود.');
    const nextUsed = Number(data.used || 0) + 1;
    const nextStatus = data.limit !== 0 && nextUsed >= data.limit ? 'exhausted' : 'active';
    tx.update(ref, { used: nextUsed, status: nextStatus, updatedAt: FieldValue.serverTimestamp() });
    tx.create(redemptionRef, { uid, redeemedAt: FieldValue.serverTimestamp() });
    content = String(data.content || '');
  });
  return { success: true, content };
});

exports.manageRedeemCode = onCall(async (request) => {
  requireAdmin(request);
  const action = String(request.data?.action || '');
  const codeIdValue = String(request.data?.codeId || '');
  if (!/^[a-f0-9]{64}$/.test(codeIdValue)) throw new HttpsError('invalid-argument', 'معرّف غير صالح.');
  const ref = codes.doc(codeIdValue);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'الكود غير موجود.');
    const data = snap.data();
    if (action === 'delete') {
      // Remove the code document. Its redemption subcollection is not exposed to clients.
      tx.delete(ref);
    } else if (action === 'toggle') {
      const status = data.status === 'paused' ? (data.limit !== 0 && data.used >= data.limit ? 'exhausted' : 'active') : 'paused';
      tx.update(ref, { status, updatedAt: FieldValue.serverTimestamp() });
    } else if (action === 'republish') {
      // إعادة النشر تعيد تفعيل الكود وتصفّر عداد الاستخدامات وسجل المستفيدين.
      tx.update(ref, { status: 'active', used: 0, generation: Number(data.generation || 0) + 1, updatedAt: FieldValue.serverTimestamp(), republishedAt: FieldValue.serverTimestamp() });
    } else {
      throw new HttpsError('invalid-argument', 'عملية غير معروفة.');
    }
  });
  return { success: true };
});
