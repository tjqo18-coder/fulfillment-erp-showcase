import React, { useState, useEffect } from 'react';
import { collection, addDoc, getDocs, query, where, serverTimestamp } from 'firebase/firestore';
import { db, appId, auth } from '../firebase';
import { 
  sendPasswordResetEmail, 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword,
  sendEmailVerification, 
  updateProfile, 
  signOut, 
  signInAnonymously 
} from 'firebase/auth';
import { 
  ArrowRight, ArrowLeft, CheckCircle2, Check,
  Volume2, VolumeX, Shield, Lock, User, Sparkles, X,
  Mail, KeyRound, AlertCircle, RefreshCw, Clock
} from 'lucide-react';
import PixelSquirtle from './PixelSquirtle';

// 토스 스타일 부드러운 팝 사운드
let audioCtx = null;

const playTossSound = (isSuccess = false) => {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    const baseFreq = isSuccess ? 780 : 540;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(isSuccess ? 1100 : 280, now + 0.035);

    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(now);
    osc.stop(now + 0.035);
  } catch (e) {}
};

export default function Login({ 
  loginInput, 
  setLoginInput, 
  handleLogin, 
  handleEmailLogin,
  loginError, 
  setLoginError,
  isDbLoading, 
  connectionStatus, 
  connectionError 
}) {
  const [soundEnabled, setSoundEnabled] = useState(true);
  
  // 접촉(ACCESS) 시 로그인 창 살아나는 상태
  const [isFormVisible, setIsFormVisible] = useState(false);

  // ── [아이디 저장 & 도메인 선택 상태 관리] ──
  const SAVED_LOGIN_KEY = 'erp_saved_login_info_v1';

  // 로컬 저장된 아이디 정보 불러오기
  const [savedLoginInfo] = useState(() => {
    try {
      const raw = localStorage.getItem('erp_saved_login_info_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            prefix: parsed.prefix || '',
            domain: parsed.domain || '@example.com',
            customDomain: parsed.customDomain || '',
            remember: Boolean(parsed.remember)
          };
        }
      }
    } catch (e) {}
    return {
      prefix: '',
      domain: '@example.com',
      customDomain: '',
      remember: false
    };
  });

  // 로그인 모드: 'email' (기본값) | 'legacy' (기존 아이디)
  const [loginMethod, setLoginMethod] = useState('email');
  const [emailPrefix, setEmailPrefix] = useState(savedLoginInfo.prefix);
  const [selectedDomain, setSelectedDomain] = useState(savedLoginInfo.domain);
  const [customDomain, setCustomDomain] = useState(savedLoginInfo.customDomain);
  const [rememberId, setRememberId] = useState(savedLoginInfo.remember);
  const [emailPassword, setEmailPassword] = useState('');
  const [emailLoading, setEmailLoading] = useState(false);

  // 완전한 이메일 주소 조합 함수
  const getFullEmail = () => {
    const prefix = (emailPrefix || '').trim();
    if (!prefix) return '';
    // 이미 아이디 창에 @가 포함된 전체 이메일을 적은 경우 그대로 사용
    if (prefix.includes('@')) {
      return prefix.toLowerCase();
    }
    if (selectedDomain === 'custom') {
      const custom = (customDomain || '').trim();
      if (!custom) return prefix.toLowerCase();
      if (custom.startsWith('@')) {
        return `${prefix}${custom}`.toLowerCase();
      }
      return `${prefix}@${custom}`.toLowerCase();
    }
    return `${prefix}${selectedDomain}`.toLowerCase();
  };

  // 비밀번호 찾기 모달 상태
  const [isResetOpen, setIsResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetStatus, setResetStatus] = useState({ loading: false, success: false, error: '' });

  // 계정 권한 신청 모드 (1: 입력, 2: 이메일 인증 링크 확인, 3: 완료)
  const [isRequestMode, setIsRequestMode] = useState(false);
  const [requestStep, setRequestStep] = useState(1);
  const [requestForm, setRequestForm] = useState({
    name: '',
    email: '',
    department: '',
    role: '',
    reason: '',
    password: ''
  });
  const [requestStatus, setRequestStatus] = useState({ loading: false, success: false, error: '' });
  const [requestCooldown, setRequestCooldown] = useState(0);
  const [requestTimeLeft, setRequestTimeLeft] = useState(300); // 5분 = 300초

  const formatRequestTimer = (sec) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  // 5분(300초) 카운트다운 타이머
  useEffect(() => {
    let timer = null;
    if (requestStep === 2 && requestTimeLeft > 0) {
      timer = setInterval(() => {
        setRequestTimeLeft(prev => {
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
  }, [requestStep, requestTimeLeft]);

  // 3초마다 백그라운드에서 계정 신청 이메일 인증 완료 여부 자동 감지
  useEffect(() => {
    let checkInterval = null;
    if (requestStep === 2) {
      checkInterval = setInterval(async () => {
        try {
          if (auth.currentUser) {
            await auth.currentUser.reload();
            if (auth.currentUser.emailVerified) {
              clearInterval(checkInterval);
              handleRequestVerifyComplete();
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
  }, [requestStep]);

  const triggerKey = () => {
    if (soundEnabled) playTossSound();
  };

  const handleReveal = () => {
    if (soundEnabled) playTossSound(true);
    setIsFormVisible(true);
  };

  const handleCloseForm = () => {
    if (soundEnabled) playTossSound();
    setIsFormVisible(false);
    setIsRequestMode(false);
    setRequestStep(1);
    setIsResetOpen(false);
  };

  // 이메일 로그인 제출
  const onEmailSubmit = async (e) => {
    e.preventDefault();
    if (soundEnabled) playTossSound();

    const fullEmail = getFullEmail();
    if (!fullEmail) {
      if (setLoginError) setLoginError('이메일 아이디를 입력해 주세요.');
      return;
    }

    // 아이디 저장 처리 (체크 시 저장, 해제 시 안전 삭제)
    try {
      if (rememberId) {
        localStorage.setItem(SAVED_LOGIN_KEY, JSON.stringify({
          prefix: (emailPrefix || '').trim(),
          domain: selectedDomain,
          customDomain: (customDomain || '').trim(),
          remember: true
        }));
      } else {
        localStorage.removeItem(SAVED_LOGIN_KEY);
      }
    } catch (err) {}

    if (handleEmailLogin) {
      setEmailLoading(true);
      try {
        await handleEmailLogin(fullEmail, emailPassword);
      } finally {
        setEmailLoading(false);
      }
    }
  };

  // 비밀번호 재설정 메일 발송
  const handleResetPassword = async (e) => {
    e.preventDefault();
    const clean = resetEmail.trim();
    if (!clean) {
      setResetStatus({ loading: false, success: false, error: '이메일 주소를 입력해 주세요.' });
      return;
    }
    setResetStatus({ loading: true, success: false, error: '' });
    try {
      await sendPasswordResetEmail(auth, clean);
      setResetStatus({ loading: false, success: true, error: '' });
    } catch (err) {
      console.error('Password reset error:', err);
      let msg = '비밀번호 재설정 메일 발송에 실패했습니다.';
      if (err.code === 'auth/user-not-found') {
        msg = '등록되지 않은 이메일 주소입니다.';
      } else if (err.code === 'auth/invalid-email') {
        msg = '올바른 이메일 형식이 아닙니다.';
      }
      setResetStatus({ loading: false, success: false, error: msg });
    }
  };

  // 1단계: 정보 입력 후 구글 공식 이메일 인증 발송
  const handleRequestSendEmail = async (e) => {
    e.preventDefault();
    setRequestStatus({ loading: true, success: false, error: '' });

    const cleanName = (requestForm.name || '').trim();
    const cleanEmail = (requestForm.email || '').trim().toLowerCase();
    const cleanDept = (requestForm.department || '').trim();
    const cleanRole = (requestForm.role || '').trim();
    const cleanPw = (requestForm.password || '').trim();

    if (!cleanName) {
      setRequestStatus({ loading: false, success: false, error: '성명(실명)을 입력해 주세요.' });
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setRequestStatus({ loading: false, success: false, error: '올바른 이메일 주소를 입력해 주세요.' });
      return;
    }
    if (!cleanDept || !cleanRole) {
      setRequestStatus({ loading: false, success: false, error: '소속 부서와 직책을 입력해 주세요.' });
      return;
    }
    if (!cleanPw || cleanPw.length < 6) {
      setRequestStatus({ loading: false, success: false, error: '비밀번호는 최소 6자 이상이어야 합니다.' });
      return;
    }

    try {
      // 1. Firebase Auth 계정 생성
      const userCredential = await createUserWithEmailAndPassword(auth, cleanEmail, cleanPw);
      const newAuthUser = userCredential.user;

      // 2. 실명 프로필 바인딩
      await updateProfile(newAuthUser, { displayName: cleanName });

      // 3. 구글 공식 이메일 확인 링크 발송
      await sendEmailVerification(newAuthUser);

      setRequestStep(2);
      setRequestTimeLeft(300); // 5분 유효시간 가동
      setRequestStatus({ loading: false, success: false, error: '' });
      setRequestCooldown(60);
      const interval = setInterval(() => {
        setRequestCooldown(prev => {
          if (prev <= 1) {
            clearInterval(interval);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (err) {
      console.error('계정 신청 인증 메일 발송 오류:', err);
      let msg = '인증 메일 발송 중 오류가 발생했습니다.';
      if (err.code === 'auth/email-already-in-use') {
        try {
          // 이미 Firebase Auth에 계정이 존재하는 경우 자동 복구 시도
          const credential = await signInWithEmailAndPassword(auth, cleanEmail, cleanPw);
          const existingAuthUser = credential.user;

          // 1) 아직 이메일 링크를 안 누른 경우 -> 인증 메일 재발송하고 바로 2단계(인증 대기) 화면으로 자동 전환!
          if (!existingAuthUser.emailVerified) {
            await sendEmailVerification(existingAuthUser);
            setRequestStep(2);
            setRequestTimeLeft(300); // 5분 유효시간 가동
            setRequestStatus({
              loading: false,
              success: false,
              error: '이전에 등록을 시작했던 계정입니다. 확인 메일을 다시 발송했으니 메일함에서 파란색 링크를 클릭해 주세요.'
            });
            setRequestCooldown(60);
            const interval = setInterval(() => {
              setRequestCooldown(prev => {
                if (prev <= 1) {
                  clearInterval(interval);
                  return 0;
                }
                return prev - 1;
              });
            }, 1000);
            return;
          }

          // 2) 이미 이메일 인증이 완료된 경우 -> 신청서 제출 여부 확인
          const reqColRef = collection(db, 'artifacts', appId, 'public', 'data', 'erpRequests');
          const reqSnap = await getDocs(query(reqColRef, where('email', '==', cleanEmail)));
          const hasPending = !reqSnap.empty && reqSnap.docs.some(d => d.data().status === 'pending');

          if (hasPending) {
            setRequestStatus({
              loading: false,
              success: false,
              error: '이메일 인증이 이미 완료되어 현재 관리자 승인 대기 중입니다. 관리자가 승인한 후 로그인해 주세요.'
            });
            return;
          }

          // 3) 만약 인증은 되었는데 신청서가 안 올라갔다면 자동 제출 후 3단계(완료) 이동!
          await addDoc(reqColRef, {
            name: cleanName,
            email: cleanEmail,
            desiredId: cleanEmail.split('@')[0],
            dept: cleanDept,
            department: cleanDept,
            role: cleanRole,
            reason: (requestForm.reason || '').trim(),
            firebaseUid: existingAuthUser.uid,
            emailVerified: true,
            type: 'access',
            status: 'pending',
            createdAt: serverTimestamp()
          });

          await signOut(auth);
          await signInAnonymously(auth);

          setRequestStep(3);
          setRequestStatus({ loading: false, success: true, error: '' });
          return;
        } catch (authErr) {
          if (authErr.code === 'auth/wrong-password' || authErr.code === 'auth/invalid-credential') {
            setRequestStatus({
              loading: false,
              success: false,
              error: '이미 신청 진행 중인 이메일입니다. 입력하신 비밀번호가 이전 신청 시 입력한 비밀번호와 일치하지 않습니다. 비밀번호를 잊으셨다면 로그인 창의 [비밀번호 찾기]를 이용해 주세요.'
            });
            return;
          }
        }
        msg = '이미 가입되어 있거나 신청 중인 이메일 주소입니다. 로그인 화면을 이용해 주세요.';
      } else if (err.code === 'auth/invalid-email') {
        msg = '올바른 이메일 형식이 아닙니다.';
      } else if (err.code === 'auth/weak-password') {
        msg = '비밀번호가 너무 취약합니다. 6자리 이상 영문/숫자를 조합해 주세요.';
      } else {
        msg = err.message || msg;
      }
      setRequestStatus({ loading: false, success: false, error: msg });
    }
  };

  // 2단계: 메일 링크 클릭 확인 (인증 안 하면 절대 안 넘어감!)
  const handleRequestVerifyComplete = async () => {
    setRequestStatus({ loading: true, success: false, error: '' });

    try {
      let currentUser = auth.currentUser;
      if (!currentUser && requestForm.email && requestForm.password) {
        try {
          const cred = await signInWithEmailAndPassword(auth, requestForm.email.trim().toLowerCase(), requestForm.password);
          currentUser = cred.user;
        } catch (signErr) {
          console.warn('재로그인 실패:', signErr);
        }
      }

      if (!currentUser) {
        setRequestStatus({ loading: false, success: false, error: '인증 세션이 만료되었습니다. 처음부터 다시 시도해 주세요.' });
        return;
      }

      // 구글 인증 서버 최신 상태 리로드
      await currentUser.reload();

      // ★ 핵심: 링크 클릭 안 했으면 다음으로 절대 넘어가지 않음!
      if (!currentUser.emailVerified) {
        if (requestTimeLeft <= 0) {
          setRequestStatus({ loading: false, success: false, error: '인증 유효시간(5분)이 만료되었습니다. 아래 [메일 다시 보내기]를 눌러 새 인증 메일을 받아주세요.' });
        } else {
          setRequestStatus({
            loading: false,
            success: false,
            error: '아직 최신 인증 링크가 클릭되지 않았습니다. 메일함에 여러 개의 인증 메일이 있다면 가장 최근(마지막)에 수신된 메일의 파란색 링크를 눌러주세요.'
          });
        }
        return;
      }

      // 이메일 인증이 확인된 경우에만 최종 신청서 등록!
      const cleanEmail = (requestForm.email || '').trim().toLowerCase();
      const reqRef = collection(db, 'artifacts', appId, 'public', 'data', 'erpRequests');
      await addDoc(reqRef, {
        name: requestForm.name.trim(),
        email: cleanEmail,
        desiredId: cleanEmail.split('@')[0],
        dept: requestForm.department.trim(),
        department: requestForm.department.trim(),
        role: requestForm.role.trim(),
        reason: (requestForm.reason || '').trim(),
        firebaseUid: currentUser.uid,
        emailVerified: true,
        type: 'access',
        status: 'pending',
        createdAt: serverTimestamp()
      });

      // Firebase Auth 세션 정리
      await signOut(auth);
      await signInAnonymously(auth);

      setRequestStep(3);
      setRequestStatus({ loading: false, success: true, error: '' });
    } catch (err) {
      console.error('인증 완료 처리 오류:', err);
      setRequestStatus({ loading: false, success: false, error: '확인 중 오류가 발생했습니다: ' + err.message });
    }
  };

  // 인증 메일 재발송
  const handleResendRequestEmail = async () => {
    if (requestCooldown > 0 || !auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      setRequestTimeLeft(300); // 5분 유효시간 재설정
      setRequestCooldown(60);
      const interval = setInterval(() => {
        setRequestCooldown(prev => {
          if (prev <= 1) {
            clearInterval(interval);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      alert('인증 메일을 다시 발송했습니다. 메일함을 확인해 주세요.');
    } catch (err) {
      setRequestStatus(prev => ({ ...prev, error: '재발송 실패: ' + err.message }));
    }
  };

  return (
    <div className="relative min-h-screen w-full flex flex-col justify-between items-center bg-[#f2f4f6] text-slate-900 font-sans antialiased select-none px-6 py-10 sm:py-14 overflow-hidden">
      
      {/* ── 🌤️ 1. 토스 시그니처 소프트 앰비언트 (Pure Light) ── */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {/* 상단 부드러운 스카이블루 헤일로 */}
        <div className="absolute -top-[20%] left-1/2 -translate-x-1/2 w-[850px] h-[500px] bg-gradient-to-b from-[#3182f6]/10 via-[#3182f6]/5 to-transparent rounded-full blur-[130px]" />
        {/* 하단 미세 클린 앰비언트 */}
        <div className="absolute -bottom-[20%] left-1/2 -translate-x-1/2 w-[700px] h-[400px] bg-indigo-500/5 rounded-full blur-[140px]" />
      </div>

      {/* ── 2. 상단 토스 스타일 미니멀 헤더 ── */}
      <header className="relative z-10 w-full max-w-4xl flex items-center justify-between">
        <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 border border-slate-200/80 backdrop-blur-md shadow-xs">
          <span className="w-2 h-2 rounded-full bg-[#3182f6] shadow-[0_0_8px_rgba(49,130,246,0.6)] animate-pulse" />
          <span className="text-[11px] font-bold tracking-wider text-slate-600 uppercase font-mono">
            CLOUD CONNECTED
          </span>
        </div>

        {/* 사운드 토글 */}
        <button
          type="button"
          onClick={() => {
            const next = !soundEnabled;
            setSoundEnabled(next);
            if (next) playTossSound();
          }}
          className="p-2 rounded-full text-slate-400 hover:text-slate-700 bg-white/80 hover:bg-white border border-slate-200/80 backdrop-blur-md shadow-xs transition-all active:scale-95 cursor-pointer"
          title={soundEnabled ? "사운드 켜짐" : "사운드 꺼짐"}
        >
          {soundEnabled ? <Volume2 size={16} className="text-[#3182f6]" /> : <VolumeX size={16} />}
        </button>
      </header>

      {/* ── 3. 중앙 메인 인터랙션 영역 ── */}
      <main className="relative z-10 w-full max-w-[390px] my-auto flex flex-col items-center">
        
        {/* 상단 타이틀: 오직 ERP PRO만 명료하게 표기 */}
        <div className={`text-center transition-all duration-500 ease-out ${isFormVisible ? 'mb-5 -translate-y-1' : 'mb-8'}`}>
          {/* 토스 블루 심볼 뱃지 */}
          <div className="w-14 h-14 mx-auto rounded-[22px] bg-gradient-to-tr from-[#3182f6] to-[#5b9cf6] text-white flex items-center justify-center shadow-lg shadow-[#3182f6]/25 mb-4">
            <Shield size={24} className="fill-white/20" />
          </div>

          <h1 className="text-3xl sm:text-[38px] font-black tracking-tight text-slate-900">
            ERP PRO
          </h1>
        </div>

        {/* ── [상태 1] 대기 모드: 군더더기 없는 순수 ACCESS 버튼 ── */}
        {!isFormVisible ? (
          <div className="flex flex-col items-center animate-in fade-in zoom-in-95 duration-400">
            <button
              type="button"
              onClick={handleReveal}
              className="group relative flex items-center gap-3 px-8 py-4 rounded-2xl bg-[#3182f6] hover:bg-[#2272eb] text-white shadow-xl shadow-[#3182f6]/30 active:scale-95 transition-all duration-300 cursor-pointer"
            >
              <span className="text-[15px] font-black tracking-wider uppercase font-mono">
                ACCESS
              </span>
              <ArrowRight size={18} className="text-white group-hover:translate-x-1 transition-transform" />
            </button>
          </div>
        ) : (
          /* ── [상태 2] ACCESS 클릭 시 살아난 토스 화이트 로그인 카드 ── */
          <div className="w-full relative animate-in fade-in slide-in-from-bottom-6 duration-400 ease-out">
            
            {/* 닫기 버튼 */}
            <button
              type="button"
              onClick={handleCloseForm}
              className="absolute -top-3 -right-2 p-1.5 rounded-full bg-white hover:bg-slate-100 text-slate-400 hover:text-slate-700 border border-slate-200 shadow-xs transition-all z-20 cursor-pointer"
              title="닫기"
            >
              <X size={14} />
            </button>

            <div className="w-full rounded-[28px] p-6 sm:p-7 bg-white border border-slate-200/90 shadow-[0_20px_50px_-15px_rgba(0,0,0,0.08)]">
              
              {!isRequestMode ? (
                <>
                  {/* 로그인 방식 전환 탭 (토스 스타일 세그먼트) */}
                  <div className="flex bg-[#f2f4f6] p-1 rounded-2xl mb-4">
                    <button
                      type="button"
                      onClick={() => {
                        if (soundEnabled) playTossSound();
                        setLoginMethod('email');
                        if (setLoginError) setLoginError('');
                      }}
                      className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                        loginMethod === 'email' 
                          ? 'bg-white text-[#3182f6] shadow-xs' 
                          : 'text-[#8b95a1] hover:text-[#191f28]'
                      }`}
                    >
                      이메일 로그인
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (soundEnabled) playTossSound();
                        setLoginMethod('legacy');
                        if (setLoginError) setLoginError('');
                      }}
                      className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                        loginMethod === 'legacy' 
                          ? 'bg-white text-[#3182f6] shadow-xs' 
                          : 'text-[#8b95a1] hover:text-[#191f28]'
                      }`}
                    >
                      기존 아이디 로그인
                    </button>
                  </div>

                  {/* ── [모드 A] 공식 이메일 로그인 ── */}
                  {loginMethod === 'email' ? (
                    <form onSubmit={onEmailSubmit} className="space-y-4">
                      {connectionError && (
                        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-600 text-[12px] font-semibold text-center">
                          {connectionError}
                        </div>
                      )}

                      <div className="space-y-2.5">
                        {/* 이메일 아이디 + 도메인 선택 */}
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5">
                            {/* 아이디 인풋 */}
                            <div className="relative flex-[1.2] flex items-center bg-[#f2f4f6] rounded-2xl px-3.5 py-3 border border-transparent focus-within:border-[#3182f6] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#3182f6]/20 transition-all">
                              <Mail size={17} className="text-slate-400 mr-2 shrink-0" />
                              <input
                                type="text"
                                required
                                value={emailPrefix}
                                onChange={e => setEmailPrefix(e.target.value)}
                                onKeyDown={triggerKey}
                                placeholder="아이디"
                                autoComplete="username"
                                className="w-full bg-transparent text-slate-900 text-[14px] placeholder-slate-400 outline-none font-bold"
                                autoFocus
                              />
                            </div>

                            <span className="text-slate-400 font-extrabold text-sm shrink-0">@</span>

                            {/* 도메인 선택 드롭다운 */}
                            <div className="relative flex-[1.1] flex items-center bg-[#f2f4f6] rounded-2xl px-2.5 py-3 border border-transparent focus-within:border-[#3182f6] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#3182f6]/20 transition-all">
                              <select
                                value={selectedDomain}
                                onChange={e => {
                                  setSelectedDomain(e.target.value);
                                  if (soundEnabled) playTossSound();
                                }}
                                className="w-full bg-transparent text-slate-900 text-[12px] sm:text-[13px] font-bold outline-none cursor-pointer"
                              >
                                <option value="@example.com">example.com</option>
                                <option value="@naver.com">naver.com</option>
                                <option value="@gmail.com">gmail.com</option>
                                <option value="@nate.com">nate.com</option>
                                <option value="@daum.net">daum.net</option>
                                <option value="@kakao.com">kakao.com</option>
                                <option value="custom">직접 입력</option>
                              </select>
                            </div>
                          </div>

                          {/* 직접 입력 시 커스텀 도메인 인풋 */}
                          {selectedDomain === 'custom' && (
                            <div className="relative flex items-center bg-[#f2f4f6] rounded-2xl px-4 py-2.5 border border-transparent focus-within:border-[#3182f6] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#3182f6]/20 transition-all animate-in fade-in duration-150">
                              <span className="text-slate-400 font-bold text-xs mr-2 shrink-0">도메인 직접 입력:</span>
                              <input
                                type="text"
                                required
                                value={customDomain}
                                onChange={e => setCustomDomain(e.target.value)}
                                onKeyDown={triggerKey}
                                placeholder="예: company.com 또는 @company.com"
                                className="w-full bg-transparent text-slate-900 text-[13px] placeholder-slate-400 outline-none font-bold"
                              />
                            </div>
                          )}
                        </div>

                        {/* Password 입력 */}
                        <div className="relative flex items-center bg-[#f2f4f6] rounded-2xl px-4 py-3.5 border border-transparent focus-within:border-[#3182f6] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#3182f6]/20 transition-all">
                          <Lock size={18} className="text-slate-400 mr-3 shrink-0" />
                          <input
                            type="password"
                            required
                            value={emailPassword}
                            onChange={e => setEmailPassword(e.target.value)}
                            onKeyDown={triggerKey}
                            placeholder="비밀번호"
                            autoComplete="current-password"
                            className="w-full bg-transparent text-slate-900 text-[14px] placeholder-slate-400 outline-none font-bold"
                          />
                        </div>

                        {/* 아이디 저장 체크박스 & 비밀번호 찾기 */}
                        <div className="flex items-center justify-between px-1 pt-1">
                          <label className="flex items-center gap-2 cursor-pointer select-none group">
                            <div className={`w-4 h-4 rounded-md border flex items-center justify-center transition-all ${
                              rememberId 
                                ? 'bg-[#3182f6] border-[#3182f6] text-white shadow-xs' 
                                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 group-hover:border-[#3182f6]'
                            }`}>
                              {rememberId && <Check size={12} strokeWidth={3} />}
                            </div>
                            <input
                              type="checkbox"
                              checked={rememberId}
                              onChange={e => {
                                setRememberId(e.target.checked);
                                if (soundEnabled) playTossSound();
                              }}
                              className="hidden"
                            />
                            <span className="text-[12px] font-bold text-slate-600 dark:text-slate-400 group-hover:text-slate-900 transition-colors">
                              아이디 저장
                            </span>
                          </label>

                          <button
                            type="button"
                            onClick={() => {
                              if (soundEnabled) playTossSound();
                              const current = getFullEmail();
                              if (current && !resetEmail) setResetEmail(current);
                              setIsResetOpen(true);
                            }}
                            className="text-[12px] text-slate-400 hover:text-slate-700 transition-colors font-medium hover:underline underline-offset-4 cursor-pointer"
                          >
                            비밀번호 찾기
                          </button>
                        </div>
                      </div>

                      {loginError && (
                        <div className="text-red-500 text-[12px] font-semibold text-center pt-1 animate-in fade-in duration-200">
                          {loginError}
                        </div>
                      )}

                      {/* 로그인 서브밋 버튼 */}
                      <div className="pt-2">
                        <button
                          type="submit"
                          disabled={isDbLoading || emailLoading}
                          className="w-full h-12 rounded-2xl bg-[#3182f6] hover:bg-[#2272eb] disabled:bg-blue-300 text-white font-bold text-[14px] shadow-lg shadow-[#3182f6]/25 active:scale-[0.98] transition-all flex items-center justify-center gap-2 group cursor-pointer"
                        >
                          {emailLoading || isDbLoading ? (
                            <span className="text-[13px] text-white/80">
                              {emailLoading ? '인증 확인 중...' : connectionStatus}
                            </span>
                          ) : (
                            <>
                              <span>이메일로 로그인</span>
                              <ArrowRight size={16} className="text-white group-hover:translate-x-0.5 transition-transform" />
                            </>
                          )}
                        </button>
                      </div>

                      {/* 하단 보조 액션 */}
                      <div className="pt-2 flex items-center justify-center text-[12px] text-slate-400 px-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (soundEnabled) playTossSound();
                            const current = getFullEmail();
                            if (current && !requestForm.email) {
                              setRequestForm(prev => ({ ...prev, email: current }));
                            }
                            setIsRequestMode(true);
                          }}
                          className="hover:text-slate-700 transition-colors font-medium hover:underline underline-offset-4 cursor-pointer"
                        >
                          계정 권한 신청하기
                        </button>
                      </div>
                    </form>
                  ) : (
                    /* ── [모드 B] 기존 아이디 로그인 (원클릭 보안 전환 유도) ── */
                    <form onSubmit={handleLogin} className="space-y-4">
                      {connectionError && (
                        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-600 text-[12px] font-semibold text-center">
                          {connectionError}
                        </div>
                      )}

                      {/* 🚨 11월 8일 지원 종료 및 미전환 계정 영구 삭제 강력 경고 */}
                      <div className="p-3.5 bg-rose-50 rounded-2xl border border-rose-200 flex items-start gap-2.5 text-left">
                        <AlertCircle size={18} className="text-rose-500 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-black text-rose-700">
                              기존 아이디 로그인 지원 종료 안내
                            </span>
                            <span className="px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-black">
                              11월 8일 마감
                            </span>
                          </div>
                          <p className="text-[11px] font-bold text-rose-600/90 leading-snug">
                            기존 아이디 로그인은 <strong>11월 8일(일)까지만 지원</strong>됩니다. <strong>기한 내 이메일로 전환하지 않은 계정은 영구 삭제</strong>되오니 지금 즉시 전환을 완료해 주세요.
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        {/* ID 입력 */}
                        <div className="relative flex items-center bg-[#f2f4f6] rounded-2xl px-4 py-3.5 border border-transparent focus-within:border-[#3182f6] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#3182f6]/20 transition-all">
                          <User size={18} className="text-slate-400 mr-3 shrink-0" />
                          <input
                            type="text"
                            required
                            value={loginInput.userId}
                            onChange={e => setLoginInput({ ...loginInput, userId: e.target.value })}
                            onKeyDown={triggerKey}
                            placeholder="기존 사용자 아이디"
                            autoComplete="username"
                            className="w-full bg-transparent text-slate-900 text-[14px] placeholder-slate-400 outline-none font-bold"
                            autoFocus
                          />
                        </div>

                        {/* Password 입력 */}
                        <div className="relative flex items-center bg-[#f2f4f6] rounded-2xl px-4 py-3.5 border border-transparent focus-within:border-[#3182f6] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#3182f6]/20 transition-all">
                          <Lock size={18} className="text-slate-400 mr-3 shrink-0" />
                          <input
                            type="password"
                            required
                            value={loginInput.password}
                            onChange={e => setLoginInput({ ...loginInput, password: e.target.value })}
                            onKeyDown={triggerKey}
                            placeholder="기존 비밀번호"
                            autoComplete="current-password"
                            className="w-full bg-transparent text-slate-900 text-[14px] placeholder-slate-400 outline-none font-bold"
                          />
                        </div>
                      </div>

                      {loginError && (
                        <div className="text-red-500 text-[12px] font-semibold text-center pt-1 animate-in fade-in duration-200">
                          {loginError}
                        </div>
                      )}

                      {/* 로그인 서브밋 버튼 */}
                      <div className="pt-2">
                        <button
                          type="submit"
                          disabled={isDbLoading}
                          onClick={() => soundEnabled && playTossSound()}
                          className="w-full h-12 rounded-2xl bg-[#3182f6] hover:bg-[#2272eb] text-white font-bold text-[14px] shadow-lg shadow-[#3182f6]/25 active:scale-[0.98] transition-all flex items-center justify-center gap-2 group cursor-pointer"
                        >
                          {isDbLoading ? (
                            <span className="text-[13px] text-white/80">{connectionStatus}</span>
                          ) : (
                            <>
                              <span>아이디로 로그인</span>
                              <ArrowRight size={16} className="text-white group-hover:translate-x-0.5 transition-transform" />
                            </>
                          )}
                        </button>
                      </div>

                      {/* 하단 보조 액션 */}
                      <div className="pt-2 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            if (soundEnabled) playTossSound();
                            setIsRequestMode(true);
                          }}
                          className="text-[12px] text-slate-400 hover:text-slate-700 transition-colors font-medium hover:underline underline-offset-4 cursor-pointer"
                        >
                          계정 권한 신청하기
                        </button>
                      </div>
                    </form>
                  )}
                </>
              ) : (
                /* ── 신규 계정 권한 신청 폼 (이메일 인증 필수 2단계) ── */
                <div className="space-y-4 text-left animate-in fade-in duration-200">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="text-[13px] font-bold text-slate-800 flex items-center gap-1.5">
                      <Mail size={15} className="text-[#3182f6]" />
                      신규 계정 권한 요청
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsRequestMode(false);
                        setRequestStep(1);
                        setRequestStatus({ loading: false, success: false, error: '' });
                      }}
                      className="p-1 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                      title="로그인으로 돌아가기"
                    >
                      <ArrowLeft size={16} />
                    </button>
                  </div>

                  {/* ── [신청 완료 단계] ── */}
                  {requestStep === 3 ? (
                    <div className="py-6 text-center space-y-3">
                      <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
                        <CheckCircle2 size={24} />
                      </div>
                      <h3 className="text-[15px] font-bold text-slate-900">이메일 인증 및 신청 완료</h3>
                      <p className="text-[12px] text-slate-500 leading-relaxed">
                        이메일 인증이 성공적으로 확인되었습니다.<br/>
                        관리자 승인 후 즉시 로그인하실 수 있습니다.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setIsRequestMode(false);
                          setRequestStep(1);
                          setRequestStatus({ loading: false, success: false, error: '' });
                        }}
                        className="mt-3 px-5 py-2.5 rounded-xl bg-[#3182f6] text-white text-[13px] font-bold shadow-md hover:bg-[#2272eb] transition-all cursor-pointer"
                      >
                        로그인으로 돌아가기
                      </button>
                    </div>
                  ) : requestStep === 2 ? (
                    /* ── [단계 2: 이메일 확인 링크 클릭 대기] (인증 안 하면 절대 안 넘어감) ── */
                    <div className="space-y-4 text-center py-2 animate-in fade-in duration-200">
                      <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#3182f6] flex items-center justify-center mx-auto">
                        <Mail size={24} />
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-slate-900">인증 메일이 발송되었습니다</h4>
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                          <strong className="text-[#3182f6] font-bold">{requestForm.email}</strong> 메일함으로 확인 링크를 전송했습니다.
                        </p>
                      </div>

                      {/* 5분 유효시간 타이머 배지 */}
                      <div className={`flex items-center justify-center gap-2 py-1.5 px-3.5 rounded-xl w-fit mx-auto text-xs font-bold border transition-all ${
                        requestTimeLeft <= 60
                          ? 'bg-rose-50 border-rose-200 text-rose-600 animate-pulse'
                          : 'bg-blue-50 border-blue-200 text-[#3182f6]'
                      }`}>
                        <Clock size={14} />
                        <span>남은 인증 시간: <strong className="font-mono text-sm font-black tracking-wider">{formatRequestTimer(requestTimeLeft)}</strong></span>
                      </div>

                      {requestTimeLeft <= 0 && (
                        <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs font-bold text-center">
                          인증 유효시간(5분)이 만료되었습니다. 아래 [메일 다시 보내기]를 눌러주세요.
                        </div>
                      )}

                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-left text-[11px] font-semibold text-slate-600 space-y-1.5">
                        <div className="flex items-start gap-1.5">
                          <span className="w-3.5 h-3.5 rounded-full bg-[#3182f6] text-white flex items-center justify-center text-[9px] shrink-0 mt-0.5 font-bold">1</span>
                          <span>메일함에서 <strong>가장 최근(마지막)에 도착한</strong> 인증 메일을 엽니다.</span>
                        </div>
                        <div className="flex items-start gap-1.5">
                          <span className="w-3.5 h-3.5 rounded-full bg-[#3182f6] text-white flex items-center justify-center text-[9px] shrink-0 mt-0.5 font-bold">2</span>
                          <span>본문의 <strong>확인 링크를 클릭</strong>합니다.</span>
                        </div>
                        <div className="flex items-start gap-1.5">
                          <span className="w-3.5 h-3.5 rounded-full bg-[#3182f6] text-white flex items-center justify-center text-[9px] shrink-0 mt-0.5 font-bold">3</span>
                          <span>링크 클릭 후 아래 <strong>[인증 확인 및 신청 완료]</strong>를 누릅니다.</span>
                        </div>
                      </div>

                      <div className="p-2.5 bg-blue-50/70 border border-blue-200/60 rounded-xl text-[11px] font-bold text-[#3182f6] text-left leading-relaxed">
                        💡 <strong>안내:</strong> 메일 링크 클릭 시 <em>"이미 사용되었습니다"</em>라고 나와도 이미 인증 처리가 완료된 상태일 수 있습니다. 아래 <strong>[인증 확인]</strong> 버튼을 눌러주세요!
                      </div>

                      {requestStatus.error && (
                        <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl text-red-600 text-xs font-bold text-left flex items-start gap-1.5">
                          <AlertCircle size={15} className="shrink-0 mt-0.5" />
                          <span>{requestStatus.error}</span>
                        </div>
                      )}

                      <div className="space-y-2 pt-1">
                        <button
                          type="button"
                          onClick={handleRequestVerifyComplete}
                          disabled={requestStatus.loading}
                          className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white font-bold text-[13px] shadow-md shadow-emerald-600/25 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
                        >
                          {requestStatus.loading ? (
                            <>
                              <RefreshCw size={14} className="animate-spin" />
                              <span>인증 상태 확인 중...</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 size={16} />
                              <span>링크 클릭 완료! (인증 확인 및 신청 완료)</span>
                            </>
                          )}
                        </button>

                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setRequestStep(1);
                              setRequestStatus({ loading: false, success: false, error: '' });
                            }}
                            className="w-1/2 py-2 rounded-xl bg-slate-100 text-slate-600 hover:text-slate-900 text-xs font-bold transition-all cursor-pointer"
                          >
                            정보 수정하기
                          </button>
                          <button
                            type="button"
                            onClick={handleResendRequestEmail}
                            disabled={requestCooldown > 0 || requestStatus.loading}
                            className="w-1/2 py-2 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 disabled:opacity-50 text-xs font-bold transition-all cursor-pointer"
                          >
                            {requestCooldown > 0 ? `재발송 (${requestCooldown}초)` : '메일 다시 보내기'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* ── [단계 1: 정보 입력 및 인증 메일 발송] ── */
                    <form onSubmit={handleRequestSendEmail} className="space-y-3">
                      <div className="space-y-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">성명 (실명) *</label>
                          <input
                            type="text"
                            required
                            value={requestForm.name}
                            onChange={e => setRequestForm({ ...requestForm, name: e.target.value })}
                            placeholder="예: 홍길동"
                            className="w-full bg-[#f2f4f6] rounded-xl px-3.5 py-2.5 text-slate-900 text-[13px] placeholder-slate-400 outline-none font-medium focus:bg-white focus:ring-2 focus:ring-[#3182f6]/20 transition-all"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">이메일 주소 (로그인 계정) *</label>
                          <input
                            type="email"
                            required
                            value={requestForm.email}
                            onChange={e => setRequestForm({ ...requestForm, email: e.target.value })}
                            placeholder="예: user@example.com"
                            className="w-full bg-[#f2f4f6] rounded-xl px-3.5 py-2.5 text-slate-900 text-[13px] placeholder-slate-400 outline-none font-medium focus:bg-white focus:ring-2 focus:ring-[#3182f6]/20 transition-all"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-500 mb-1">소속 부서 *</label>
                            <input
                              type="text"
                              required
                              value={requestForm.department}
                              onChange={e => setRequestForm({ ...requestForm, department: e.target.value })}
                              placeholder="부서 (예: 영업부)"
                              className="w-full bg-[#f2f4f6] rounded-xl px-3.5 py-2.5 text-slate-900 text-[13px] placeholder-slate-400 outline-none font-medium focus:bg-white focus:ring-2 focus:ring-[#3182f6]/20 transition-all"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-500 mb-1">직책 *</label>
                            <input
                              type="text"
                              required
                              value={requestForm.role}
                              onChange={e => setRequestForm({ ...requestForm, role: e.target.value })}
                              placeholder="직책 (예: 사원)"
                              className="w-full bg-[#f2f4f6] rounded-xl px-3.5 py-2.5 text-slate-900 text-[13px] placeholder-slate-400 outline-none font-medium focus:bg-white focus:ring-2 focus:ring-[#3182f6]/20 transition-all"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            비밀번호 * <span className="text-[10px] text-slate-400 font-normal">(6자 이상)</span>
                          </label>
                          <input
                            type="password"
                            required
                            value={requestForm.password}
                            onChange={e => setRequestForm({ ...requestForm, password: e.target.value })}
                            placeholder="로그인에 사용할 비밀번호"
                            className="w-full bg-[#f2f4f6] rounded-xl px-3.5 py-2.5 text-slate-900 text-[13px] placeholder-slate-400 outline-none font-medium focus:bg-white focus:ring-2 focus:ring-[#3182f6]/20 transition-all"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">신청 사유</label>
                          <input
                            type="text"
                            value={requestForm.reason}
                            onChange={e => setRequestForm({ ...requestForm, reason: e.target.value })}
                            placeholder="담당 업무 내용 (선택)"
                            className="w-full bg-[#f2f4f6] rounded-xl px-3.5 py-2.5 text-slate-900 text-[13px] placeholder-slate-400 outline-none font-medium focus:bg-white focus:ring-2 focus:ring-[#3182f6]/20 transition-all"
                          />
                        </div>
                      </div>

                      {requestStatus.error && (
                        <p className="text-red-500 text-[12px] text-center font-medium">{requestStatus.error}</p>
                      )}

                      <div className="pt-2 flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setIsRequestMode(false);
                            setRequestStatus({ loading: false, success: false, error: '' });
                          }}
                          className="w-1/3 h-11 rounded-xl bg-slate-100 text-slate-600 hover:text-slate-900 font-bold text-[13px] transition-all cursor-pointer"
                        >
                          취소
                        </button>
                        <button
                          type="submit"
                          disabled={requestStatus.loading}
                          className="w-2/3 h-11 rounded-xl bg-[#3182f6] text-white hover:bg-[#2272eb] font-bold text-[13px] shadow-md shadow-[#3182f6]/20 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {requestStatus.loading ? (
                            <>
                              <RefreshCw size={14} className="animate-spin" />
                              <span>인증 메일 발송 중...</span>
                            </>
                          ) : (
                            <>
                              <span>인증 메일 발송</span>
                              <ArrowRight size={15} />
                            </>
                          )}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>

          </div>
        )}

      </main>

      {/* ── 4. 비밀번호 재설정 모달 (Toss Clean Modal) ── */}
      {isResetOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-sm w-full shadow-2xl border border-slate-100 relative animate-in zoom-in-95 duration-200">
            <button
              type="button"
              onClick={() => {
                setIsResetOpen(false);
                setResetStatus({ loading: false, success: false, error: '' });
                setResetEmail('');
              }}
              className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X size={16} />
            </button>

            <div className="text-center mb-5">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#3182f6] flex items-center justify-center mx-auto mb-3">
                <KeyRound size={22} />
              </div>
              <h3 className="text-base font-black text-slate-900">비밀번호 찾기</h3>
              <p className="text-xs text-slate-500 font-medium mt-1 leading-relaxed">
                가입 시 등록하신 이메일 주소를 입력하시면 비밀번호 재설정 링크를 보내드립니다.
              </p>
            </div>

            {resetStatus.success ? (
              <div className="py-4 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
                  <CheckCircle2 size={24} />
                </div>
                <p className="text-xs font-bold text-slate-800 leading-relaxed">
                  재설정 링크가 이메일로 발송되었습니다.<br/>메일함을 확인해 주세요.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIsResetOpen(false);
                    setResetStatus({ loading: false, success: false, error: '' });
                    setResetEmail('');
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#3182f6] text-white text-xs font-bold hover:bg-[#2272eb] transition-all cursor-pointer"
                >
                  확인
                </button>
              </div>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-3">
                <div className="relative flex items-center bg-[#f2f4f6] rounded-xl px-3.5 py-3 border border-transparent focus-within:border-[#3182f6] focus-within:bg-white transition-all">
                  <Mail size={16} className="text-slate-400 mr-2.5 shrink-0" />
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={e => setResetEmail(e.target.value)}
                    placeholder="등록된 이메일 주소"
                    className="w-full bg-transparent text-xs font-bold text-slate-900 outline-none"
                    autoFocus
                  />
                </div>

                {resetStatus.error && (
                  <p className="text-red-500 text-[11px] font-bold text-center">{resetStatus.error}</p>
                )}

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsResetOpen(false);
                      setResetStatus({ loading: false, success: false, error: '' });
                    }}
                    className="w-1/3 py-2.5 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold hover:bg-slate-200 transition-all cursor-pointer"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    disabled={resetStatus.loading}
                    className="w-2/3 py-2.5 rounded-xl bg-[#3182f6] text-white text-xs font-bold hover:bg-[#2272eb] disabled:bg-blue-300 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {resetStatus.loading ? (
                      <>
                        <RefreshCw size={14} className="animate-spin" />
                        <span>발송 중...</span>
                      </>
                    ) : (
                      <span>재설정 링크 발송</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ── 5. 하단 미니멀 푸터 ── */}
      <footer className="relative z-10 w-full max-w-4xl flex items-center justify-between text-[11px] text-slate-400 font-medium tracking-tight">
        <span>ERP PRO System</span>
        <span>Secure Cloud Environment</span>
      </footer>

      {/* ── 6. 5분 미조작 시 아장아장 걸어다니는 썬글라스 도트 꼬부기 ── */}
      <PixelSquirtle />

    </div>
  );
}
