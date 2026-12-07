import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, Mail, Lock, CheckCircle2, AlertCircle, AlertTriangle,
  ArrowRight, RefreshCw, X, Sparkles, Send, ExternalLink, Clock
} from 'lucide-react';
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  updateProfile
} from 'firebase/auth';
import { doc, updateDoc, deleteField } from 'firebase/firestore';
import { auth } from '../firebase';

/**
 * 토스(Toss) 스타일 미니멀 & 클린 UI
 * 구글 공식 이메일 인증 기반 계정 보안 전환 모달
 */
export default function EmailMigrationModal({
  user,
  isOpen,
  onClose,
  onSuccess,
  getCollectionRef
}) {
  const [step, setStep] = useState(1); // 1: 입력 단계, 2: 메일 발송 대기 단계, 3: 완료 단계
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [verifyTimeLeft, setVerifyTimeLeft] = useState(300); // 5분 = 300초

  const formatTimer = (sec) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  // 5분(300초) 카운트다운 타이머
  useEffect(() => {
    let timer = null;
    if (step === 2 && verifyTimeLeft > 0) {
      timer = setInterval(() => {
        setVerifyTimeLeft(prev => {
          if (prev <= 1) {
            clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [step, verifyTimeLeft]);

  // 3초마다 백그라운드에서 이메일 인증 완료 여부 자동 감지
  useEffect(() => {
    let checkInterval = null;
    if (step === 2) {
      checkInterval = setInterval(async () => {
        try {
          if (auth.currentUser) {
            await auth.currentUser.reload();
            if (auth.currentUser.emailVerified) {
              clearInterval(checkInterval);
              handleVerifyComplete();
            }
          }
        } catch (e) {
          // 백그라운드 에러 무시
        }
      }, 3000);
    }
    return () => {
      if (checkInterval) clearInterval(checkInterval);
    };
  }, [step]);

  if (!isOpen || !user) return null;

  // 1단계: 계정 생성 및 구글 공식 인증 메일 발송
  const handleSendVerification = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('이메일 주소를 입력해 주세요.');
      return;
    }
    if (!password || password.length < 6) {
      setErrorMsg('새 비밀번호는 최소 6자 이상이어야 합니다.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('새 비밀번호와 비밀번호 확인이 일치하지 않습니다.');
      return;
    }

    setLoading(true);
    try {
      // 1. Firebase Auth 계정 생성
      const userCredential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      const newAuthUser = userCredential.user;

      // 사용자 실명(displayName) 설정 (메일 템플릿 %DISPLAY_NAME% 치환 연동)
      if (user.name) {
        try {
          await updateProfile(newAuthUser, { displayName: user.name });
        } catch (nameErr) {
          console.warn('Failed to set displayName:', nameErr);
        }
      }

      // 2. 구글 공식 이메일 확인 링크 발송 (100% 무료)
      await sendEmailVerification(newAuthUser);

      setStep(2);
      setVerifyTimeLeft(300); // 5분 유효시간 타이머 가동
      startResendTimer();
    } catch (err) {
      console.error('Firebase Auth 계정 생성 오류:', err);
      if (err.code === 'auth/email-already-in-use') {
        try {
          // 이미 Firebase Auth에 계정이 생성되어 있는 경우 해당 비밀번호로 로그인하여 자동 복구
          const credential = await signInWithEmailAndPassword(auth, cleanEmail, password);
          const existingAuthUser = credential.user;

          // 실명 프로필 보정
          if (user.name) {
            try { await updateProfile(existingAuthUser, { displayName: user.name }); } catch (e) {}
          }

          // 1. 아직 이메일 링크를 안 누른 경우: 새 인증 메일 보내고 바로 2단계(인증 대기) 화면으로 이동!
          if (!existingAuthUser.emailVerified) {
            await sendEmailVerification(existingAuthUser);
            setStep(2);
            setVerifyTimeLeft(300); // 5분 타이머 가동
            startResendTimer();
            setErrorMsg('');
            return;
          }

          // 2. 이미 이메일 인증 링크를 누른 경우: 즉시 DB 바인딩 및 전환 완료 처리!
          const userDocRef = doc(getCollectionRef('users'), user.firestoreId);
          await updateDoc(userDocRef, {
            email: cleanEmail,
            firebaseUid: existingAuthUser.uid,
            migratedAt: new Date().toISOString(),
            password: deleteField() // 평문 비밀번호 영구 파기
          });

          setStep(3);
          setTimeout(() => {
            if (onSuccess) {
              onSuccess({
                ...user,
                email: cleanEmail,
                firebaseUid: existingAuthUser.uid
              });
            }
          }, 1500);
          return;

        } catch (loginErr) {
          if (loginErr.code === 'auth/wrong-password' || loginErr.code === 'auth/invalid-credential') {
            setErrorMsg('해당 이메일로 이미 계정 생성이 시도되었습니다. 이전 시도 시 입력하셨던 비밀번호와 다릅니다. 이전에 입력하셨던 비밀번호를 입력해 주시거나, 로그인 화면의 [비밀번호 찾기]를 이용해 주세요.');
            return;
          }
        }
        setErrorMsg('이미 등록된 이메일 주소입니다. 다른 이메일을 입력해 주세요.');
      } else if (err.code === 'auth/invalid-email') {
        setErrorMsg('올바른 이메일 형식이 아닙니다.');
      } else if (err.code === 'auth/weak-password') {
        setErrorMsg('비밀번호가 너무 취약합니다. 6자리 이상 영문/숫자를 조합해 주세요.');
      } else {
        setErrorMsg(err.message || '인증 메일 발송 중 오류가 발생했습니다.');
      }
    } finally {
      setLoading(false);
    }
  };

  // 재발송 쿨다운 타이머
  const startResendTimer = () => {
    setResendCooldown(60);
    const interval = setInterval(() => {
      setResendCooldown(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  // 재발송 핸들러
  const handleResendEmail = async () => {
    if (resendCooldown > 0 || !auth.currentUser) return;
    setLoading(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setVerifyTimeLeft(300); // 5분 유효시간 재설정
      startResendTimer();
      alert('인증 메일을 다시 발송했습니다. 메일함을 확인해 주세요.');
    } catch (err) {
      setErrorMsg('메일 재발송 실패: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  // 2단계: 메일 링크 클릭 확인 & Firestore 권한 100% 유지 업데이트
  const handleVerifyComplete = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      let currentUser = auth.currentUser;
      if (!currentUser && email && password) {
        try {
          const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
          currentUser = cred.user;
        } catch (signErr) {
          console.warn('재로그인 실패:', signErr);
        }
      }

      if (!currentUser) {
        setErrorMsg('인증 세션이 만료되었습니다. 다시 시도해 주세요.');
        setLoading(false);
        return;
      }

      // 구글 인증 서버에서 최신 상태 리로드
      await currentUser.reload();

      if (!currentUser.emailVerified) {
        if (verifyTimeLeft <= 0) {
          setErrorMsg('인증 유효시간(5분)이 만료되었습니다. 아래 [다시 발송하기]를 눌러 새 인증 메일을 받아주세요.');
        } else {
          setErrorMsg('아직 최신 인증 링크가 클릭되지 않았습니다. 메일함에 여러 개의 인증 메일이 있다면 가장 최근(마지막)에 도착한 메일의 파란색 링크를 눌러주세요.');
        }
        setLoading(false);
        return;
      }

      // ★ 핵심: 기존 권한(permissions), role, dept는 100% 보존하고, email과 UID만 연결!
      // 평문 비밀번호 필드는 deleteField()로 영구 파기!
      const userDocRef = doc(getCollectionRef('users'), user.firestoreId);
      await updateDoc(userDocRef, {
        email: email.trim(),
        firebaseUid: currentUser.uid,
        migratedAt: new Date().toISOString(),
        password: deleteField() // 평문 비밀번호 완전 삭제
      });

      setStep(3);
      setTimeout(() => {
        if (onSuccess) {
          onSuccess({
            ...user,
            email: email.trim(),
            firebaseUid: currentUser.uid
          });
        }
      }, 1500);

    } catch (err) {
      console.error('인증 완료 처리 오류:', err);
      setErrorMsg('인증 확인 중 오류가 발생했습니다: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[300] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-[28px] border border-[#e5e8eb] dark:border-slate-800 p-7 sm:p-8 max-w-md w-full shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">
        
        {/* 우측 상단 닫기 (로그인 취소) */}
        {step !== 3 && (
          <button
            onClick={onClose}
            className="absolute top-5 right-5 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-[#8b95a1] hover:text-slate-700 transition-colors cursor-pointer"
            title="전환 취소 (로그인 취소)"
          >
            <X size={18} />
          </button>
        )}

        {/* ── [단계 1] 이메일 & 새 비밀번호 입력 ── */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="text-center">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#3182f6] flex items-center justify-center mb-3 shadow-sm">
                <ShieldCheck size={28} />
              </div>
              <h3 className="text-xl font-black text-[#191f28] dark:text-white">
                보안 계정 전환 안내
              </h3>
              <p className="text-xs font-bold text-[#8b95a1] mt-1 leading-relaxed">
                <strong className="text-[#3182f6] font-black">{user.name}</strong>님, 안전한 ERP 운영을 위해 기존 아이디에서 공식 이메일 계정으로 전환을 진행합니다.
              </p>
            </div>

            {/* 🚨 11월 8일 만료 및 영구 삭제 강력 경고 배너 */}
            <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 rounded-xl border border-rose-200 dark:border-rose-900/50 flex items-start gap-2.5">
              <AlertTriangle size={18} className="text-rose-500 shrink-0 mt-0.5" />
              <div className="text-left space-y-0.5">
                <div className="text-xs font-black text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                  <span>전환 마감 기한: 2026년 11월 8일(일)까지</span>
                  <span className="px-1.5 py-0.2 rounded-md bg-rose-600 text-white text-[10px] font-black">필수</span>
                </div>
                <div className="text-[11px] font-bold text-rose-600/90 dark:text-rose-400 leading-snug">
                  기존 아이디 로그인은 <strong>11월 8일까지만 지원</strong>됩니다. 기한 내 이메일로 전환하지 않은 <strong>미전환 계정은 영구 삭제</strong> 처리되오니 지금 즉시 전환해 주세요.
                </div>
              </div>
            </div>

            {/* 권한 보존 안내 배지 */}
            <div className="p-3 bg-blue-50/70 dark:bg-blue-950/40 rounded-xl border border-blue-100 dark:border-blue-900/50 flex items-center gap-2.5">
              <Sparkles size={16} className="text-[#3182f6] shrink-0" />
              <div className="text-[11px] font-bold text-blue-900 dark:text-blue-200 leading-tight">
                현재 부여받으신 <span className="underline font-black">{user.permissions?.length || 0}개 메뉴 권한</span>과 부서/직급 정보는 <strong>100% 그대로 유지</strong>됩니다.
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-xl text-red-600 dark:text-red-300 text-xs font-bold flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSendVerification} className="space-y-3">
              <div>
                <label className="text-xs font-black text-[#191f28] dark:text-white block mb-1">
                  전환할 이메일 주소
                </label>
                <div className="relative flex items-center bg-[#f2f4f6] dark:bg-slate-800 rounded-xl px-3.5 py-3 border border-transparent focus-within:border-[#3182f6] focus-within:bg-white dark:focus-within:bg-slate-900 transition-all">
                  <Mail size={16} className="text-[#8b95a1] mr-2.5 shrink-0" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="예: yourname@example.com"
                    className="w-full bg-transparent text-xs sm:text-sm font-bold text-[#191f28] dark:text-white outline-none"
                    autoFocus
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-black text-[#191f28] dark:text-white block mb-1">
                  새 비밀번호 (6자리 이상)
                </label>
                <div className="relative flex items-center bg-[#f2f4f6] dark:bg-slate-800 rounded-xl px-3.5 py-3 border border-transparent focus-within:border-[#3182f6] focus-within:bg-white dark:focus-within:bg-slate-900 transition-all">
                  <Lock size={16} className="text-[#8b95a1] mr-2.5 shrink-0" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="새 비밀번호 입력"
                    className="w-full bg-transparent text-xs sm:text-sm font-bold text-[#191f28] dark:text-white outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-black text-[#191f28] dark:text-white block mb-1">
                  새 비밀번호 확인
                </label>
                <div className="relative flex items-center bg-[#f2f4f6] dark:bg-slate-800 rounded-xl px-3.5 py-3 border border-transparent focus-within:border-[#3182f6] focus-within:bg-white dark:focus-within:bg-slate-900 transition-all">
                  <Lock size={16} className="text-[#8b95a1] mr-2.5 shrink-0" />
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="새 비밀번호 다시 입력"
                    className="w-full bg-transparent text-xs sm:text-sm font-bold text-[#191f28] dark:text-white outline-none"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-xl bg-[#3182f6] hover:bg-[#2272eb] disabled:bg-blue-300 text-white font-black text-xs sm:text-sm shadow-md shadow-[#3182f6]/25 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <RefreshCw size={15} className="animate-spin" />
                      <span>인증 메일 발송 중...</span>
                    </>
                  ) : (
                    <>
                      <span>인증 확인 메일 발송</span>
                      <ArrowRight size={16} />
                    </>
                  )}
                </button>
              </div>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="text-xs font-bold text-[#8b95a1] hover:text-rose-500 transition-colors cursor-pointer"
                >
                  전환 취소 (로그인 화면으로 돌아가기)
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ── [단계 2] 구글 인증 메일 링크 확인 대기 ── */}
        {step === 2 && (
          <div className="space-y-5 text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center mb-3 shadow-sm">
              <Mail size={28} />
            </div>

            <div>
              <h3 className="text-xl font-black text-[#191f28] dark:text-white">
                인증 메일이 발송되었습니다!
              </h3>
              <p className="text-xs font-bold text-[#8b95a1] mt-1.5">
                <strong className="text-[#3182f6]">{email}</strong> 메일함으로 확인 링크를 보냈습니다.
              </p>
            </div>

            {/* 5분(300초) 카운트다운 타이머 배지 */}
            <div className={`flex items-center justify-center gap-2 py-2 px-4 rounded-xl w-fit mx-auto text-xs font-bold border transition-all ${
              verifyTimeLeft <= 60
                ? 'bg-rose-50 border-rose-200 text-rose-600 dark:bg-rose-950/40 dark:border-rose-900/50 dark:text-rose-300 animate-pulse'
                : 'bg-blue-50 border-blue-200 text-[#3182f6] dark:bg-blue-950/40 dark:border-blue-900/40 dark:text-blue-300'
            }`}>
              <Clock size={15} />
              <span>
                인증 유효시간: <strong className="font-mono text-sm font-black tracking-wider">{formatTimer(verifyTimeLeft)}</strong>
              </span>
            </div>

            {verifyTimeLeft <= 0 && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs font-bold text-center">
                인증 유효시간(5분)이 만료되었습니다. 아래 버튼을 눌러 새 인증 메일을 받아주세요.
              </div>
            )}

            <div className="p-4 bg-[#f9fafb] dark:bg-slate-800/60 rounded-2xl border border-[#e5e8eb] dark:border-slate-800 text-left text-xs font-bold text-[#4e5968] dark:text-slate-300 space-y-2">
              <div className="flex items-start gap-2">
                <span className="w-4 h-4 rounded-full bg-[#3182f6] text-white flex items-center justify-center text-[10px] shrink-0 mt-0.5">1</span>
                <span>메일함에서 <strong>가장 최근(마지막)에 도착한</strong> 확인 메일을 엽니다.</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="w-4 h-4 rounded-full bg-[#3182f6] text-white flex items-center justify-center text-[10px] shrink-0 mt-0.5">2</span>
                <span>메일 본문의 <strong>파란색 확인 링크</strong>를 클릭합니다.</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="w-4 h-4 rounded-full bg-[#3182f6] text-white flex items-center justify-center text-[10px] shrink-0 mt-0.5">3</span>
                <span>링크 클릭 후 아래의 <strong>[인증 완료 확인]</strong> 버튼을 누르면 끝납니다.</span>
              </div>
            </div>

            <div className="p-3 bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/60 dark:border-blue-900/40 rounded-xl text-[11px] font-bold text-[#3182f6] text-left leading-relaxed">
              💡 <strong>참고:</strong> 메일 링크를 눌렀을 때 <em>"이미 사용되었습니다"</em>라고 나와도 이미 인증 처리가 완료된 상태일 수 있습니다. 아래 <strong>[인증 완료 확인]</strong> 버튼을 눌러주시면 즉시 통과됩니다!
            </div>

            {errorMsg && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-xl text-red-600 dark:text-red-300 text-xs font-bold flex items-center gap-2 text-left">
                <AlertCircle size={15} className="shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={handleVerifyComplete}
                disabled={loading}
                className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white font-black text-xs sm:text-sm shadow-md shadow-emerald-600/25 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <>
                    <RefreshCw size={15} className="animate-spin" />
                    <span>인증 상태 확인 중...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={16} />
                    <span>링크 클릭 완료! (인증 완료 확인)</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleResendEmail}
                disabled={resendCooldown > 0 || loading}
                className="w-full py-2.5 rounded-xl border border-[#e5e8eb] dark:border-slate-800 text-xs font-bold text-[#8b95a1] hover:text-[#191f28] dark:hover:text-white disabled:opacity-50 transition-all cursor-pointer"
              >
                {resendCooldown > 0 ? `인증 메일 재발송 (${resendCooldown}초)` : '인증 메일이 안 오셨나요? 다시 발송하기'}
              </button>
            </div>
          </div>
        )}

        {/* ── [단계 3] 전환 완료 축하 화면 ── */}
        {step === 3 && (
          <div className="space-y-4 text-center py-4 animate-in zoom-in-95 duration-250">
            <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <CheckCircle2 size={36} />
            </div>
            <h3 className="text-xl font-black text-[#191f28] dark:text-white">
              계정 전환이 완료되었습니다!
            </h3>
            <p className="text-xs font-bold text-[#8b95a1]">
              앞으로는 등록하신 이메일(<span className="text-[#3182f6]">{email}</span>)로 안전하게 로그인하실 수 있습니다.
            </p>
            <p className="text-[11px] font-bold text-emerald-600 animate-pulse">
              잠시 후 ERP 시스템으로 연결됩니다...
            </p>
          </div>
        )}

      </div>
    </div>
  );
}
