import React, { useState, useEffect, useRef } from 'react';

// ── 1. 사장님이 가장 귀여워하셨던 '수정 전 오리지널 도트 꼬부기' 100% 복원! ──
// (흰색 발톱, 복갑 십자선, 간지나는 썬글라스 하이라이트 + 발밑에 자연스러운 소프트 엠비언트 그림자)
const PixelSquirtleSprite = ({ step, isJumping }) => (
  <svg 
    viewBox="0 0 32 32" 
    className="w-16 h-16 drop-shadow-sm"
    style={{ imageRendering: 'pixelated' }}
  >
    {/* ── 바닥 그림자: 어색하지 않게 발 밑에 부드럽게 스며드는 엠비언트 섀도우 ── */}
    <ellipse cx="16" cy="29.5" rx="8.5" ry="1.8" fill="rgba(15, 23, 42, 0.14)" />

    {/* ── 꼬부기 본체 (뒤뚱뒤뚱 걷기 모션) ── */}
    <g transform={isJumping ? "translate(0, -6)" : (step % 2 === 0 ? "translate(0, 0)" : "translate(0, -1)")}>
      {/* 꼬리 (회오리 픽셀) */}
      <rect x="2" y="21" width="3" height="3" fill="#38bdf8" />
      <rect x="3" y="19" width="3" height="3" fill="#7dd3fc" />
      <rect x="4" y="23" width="3" height="2" fill="#0284c7" />

      {/* 등껍질 (갈색 림) */}
      <rect x="7" y="15" width="4" height="9" fill="#92400e" rx="1" />
      <rect x="8" y="16" width="3" height="7" fill="#b45309" />
      <rect x="7" y="17" width="1" height="5" fill="#fef3c7" />

      {/* 발 (사장님이 귀여워하신 교차 보행 스텝 + 앙증맞은 흰색 발톱!) */}
      {step % 2 === 0 ? (
        <>
          <rect x="10" y="27" width="4" height="3" fill="#0284c7" />
          <rect x="10" y="26" width="4" height="2" fill="#38bdf8" />
          <rect x="11" y="28.5" width="3" height="1.5" fill="#e0f2fe" />

          <rect x="19" y="26" width="4" height="3" fill="#0284c7" />
          <rect x="19" y="25" width="4" height="2" fill="#38bdf8" />
          <rect x="20" y="27.5" width="3" height="1.5" fill="#e0f2fe" />
        </>
      ) : (
        <>
          <rect x="10" y="26" width="4" height="3" fill="#0284c7" />
          <rect x="10" y="25" width="4" height="2" fill="#38bdf8" />
          <rect x="11" y="27.5" width="3" height="1.5" fill="#e0f2fe" />

          <rect x="19" y="27" width="4" height="3" fill="#0284c7" />
          <rect x="19" y="26" width="4" height="2" fill="#38bdf8" />
          <rect x="20" y="28.5" width="3" height="1.5" fill="#e0f2fe" />
        </>
      )}

      {/* 배 (노란색 복갑 + 오리지널 십자 선) */}
      <rect x="11" y="16" width="10" height="9" fill="#fde047" rx="1" />
      <rect x="12" y="17" width="8" height="7" fill="#fef08a" />
      <rect x="12" y="20" width="8" height="1" fill="#ca8a04" />
      <rect x="15" y="17" width="1" height="7" fill="#ca8a04" />

      {/* 팔 (흔들흔들) */}
      {step % 2 === 0 ? (
        <>
          <rect x="8" y="18" width="3" height="4" fill="#38bdf8" />
          <rect x="21" y="19" width="3" height="4" fill="#38bdf8" />
        </>
      ) : (
        <>
          <rect x="8" y="19" width="3" height="4" fill="#38bdf8" />
          <rect x="21" y="18" width="3" height="4" fill="#38bdf8" />
        </>
      )}

      {/* 머리 (둥글고 귀여운 하늘색 도트) */}
      <rect x="10" y="5" width="13" height="11" fill="#38bdf8" rx="2" />
      <rect x="11" y="4" width="11" height="13" fill="#38bdf8" rx="2" />
      <rect x="12" y="6" width="9" height="9" fill="#7dd3fc" />
      <rect x="9" y="7" width="2" height="6" fill="#0284c7" />

      {/* 입 (귀엽게 벌린 입) */}
      <rect x="14" y="13" width="5" height="2" fill="#e11d48" />
      <rect x="15" y="14" width="3" height="1" fill="#fda4af" />

      {/* ── 꼬부기단 두목의 간지나는 뾰족 썬글라스 + 2색 반사광 ── */}
      <polygon points="9,7 16,11 17,11 24,7 23,12 17,12 16,12 10,12" fill="#020617" />
      <polygon points="10,8 15,11 10,11" fill="#0f172a" />
      <polygon points="23,8 18,11 23,11" fill="#0f172a" />
      <rect x="11" y="9" width="2" height="1" fill="#ffffff" />
      <rect x="12" y="10" width="1" height="1" fill="#94a3b8" />
      <rect x="20" y="9" width="2" height="1" fill="#ffffff" />
      <rect x="21" y="10" width="1" height="1" fill="#94a3b8" />
    </g>
  </svg>
);

// ── 2. 사이렌 도트 펭귄 ──
const PixelPenguinSprite = ({ step, isJumping }) => {
  return (
    <svg 
      viewBox="0 0 32 32" 
      className="w-16 h-16 drop-shadow-sm"
      style={{ imageRendering: 'pixelated' }}
    >
      <ellipse cx="16" cy="29.5" rx="7.5" ry="1.8" fill="rgba(15, 23, 42, 0.14)" />

      <g 
        transform={isJumping ? "translate(0, -6)" : (step % 2 === 0 ? "translate(0, 0)" : "translate(0, -1)")}
        style={{ transformOrigin: '16px 28px' }}
      >
        {/* 확성기 & 사이렌 */}
        <rect x="15" y="10" width="2" height="2" fill="#475569" />
        <rect x="14" y="7" width="4" height="3" fill="#e11d48" rx="1" />
        <rect x="15" y="8" width="2" height="1" fill="#ffffff" />
        <polygon points="14,8 9,6 9,11 14,9" fill="#fca5a5" />
        <polygon points="18,8 23,6 23,11 18,9" fill="#fca5a5" />
        <circle cx="16" cy="8" r="3" fill="#f43f5e" opacity={step % 2 === 0 ? "0.6" : "0.2"} />

        {/* 펭귄 몸통 */}
        <rect x="11" y="12" width="10" height="16" fill="#0f172a" rx="3" />
        <rect x="10" y="14" width="12" height="14" fill="#0f172a" rx="3" />
        <rect x="19" y="14" width="3" height="13" fill="#64748b" rx="1" />

        {/* 흰 얼굴 & 배 */}
        <rect x="12" y="14" width="8" height="13" fill="#ffffff" rx="2" />
        <rect x="11" y="16" width="10" height="10" fill="#ffffff" rx="2" />

        {/* 눈 & 볼터치 & 부리 */}
        <rect x="13" y="16" width="1.5" height="2" fill="#0f172a" />
        <rect x="17" y="16" width="1.5" height="2" fill="#0f172a" />
        <rect x="11.5" y="18" width="2" height="1" fill="#f472b6" />
        <rect x="18.5" y="18" width="2" height="1" fill="#f472b6" />
        <rect x="14" y="17.5" width="4" height="1.5" fill="#f59e0b" rx="0.5" />
        <rect x="15" y="17.5" width="2" height="1" fill="#fef08a" />

        {/* 날개 */}
        {step % 2 === 0 ? (
          <>
            <rect x="9" y="17" width="2" height="6" fill="#0f172a" rx="1" />
            <rect x="21" y="18" width="2" height="5" fill="#475569" rx="1" />
          </>
        ) : (
          <>
            <rect x="9" y="18" width="2" height="5" fill="#0f172a" rx="1" />
            <rect x="21" y="17" width="2" height="6" fill="#475569" rx="1" />
          </>
        )}

        {/* 발 */}
        {step % 2 === 0 ? (
          <>
            <rect x="11.5" y="28" width="3.5" height="1.8" fill="#f59e0b" rx="0.5" />
            <rect x="17" y="27.5" width="3.5" height="1.8" fill="#d97706" rx="0.5" />
          </>
        ) : (
          <>
            <rect x="11.5" y="27.5" width="3.5" height="1.8" fill="#d97706" rx="0.5" />
            <rect x="17" y="28" width="3.5" height="1.8" fill="#f59e0b" rx="0.5" />
          </>
        )}
      </g>
    </svg>
  );
};

export default function PixelSquirtle() {
  const [isActive, setIsActive] = useState(false);
  const [character, setCharacter] = useState('squirtle');
  const [posX, setPosX] = useState(25);
  const [direction, setDirection] = useState(1);
  const [step, setStep] = useState(0);
  const [isJumping, setIsJumping] = useState(false);
  const [speechIndex, setSpeechIndex] = useState(0);

  const idleTimerRef = useRef(null);
  const IDLE_TIME_MS = 5 * 60 * 1000;

  const squirtleSpeeches = [
    '님 뭐함? 😎',
    '일 안 함? 👀',
    '접촉(ACCESS) 안 누름? 🐢',
    '여기서 뭐해 님? 🕶️',
    '멍때리기 5분 돌파! ⏱️',
  ];

  const penguinSpeeches = [
    '비상! 님 뭐함? 🚨',
    '삐뽀삐뽀! 일 안 함? 🐧',
    '근태 경보 발령! 📢',
    '접촉(ACCESS) 눌러라 펭! 🐧',
    '5분간 얼어붙음 감지! ❄️',
  ];

  const currentSpeeches = character === 'penguin' ? penguinSpeeches : squirtleSpeeches;

  const pickRandomCharacter = () => {
    const chosen = Math.random() < 0.5 ? 'squirtle' : 'penguin';
    setCharacter(chosen);
    setSpeechIndex(0);
  };

  const resetIdleTimer = () => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      pickRandomCharacter();
      setIsActive(true);
    }, IDLE_TIME_MS);
  };

  useEffect(() => {
    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart'];
    const onActivity = () => {
      resetIdleTimer();
    };

    events.forEach(e => window.addEventListener(e, onActivity, { passive: true }));
    resetIdleTimer();

    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      events.forEach(e => window.removeEventListener(e, onActivity));
    };
  }, []);

  useEffect(() => {
    if (!isActive) return;

    const walkInterval = setInterval(() => {
      setStep(s => (s + 1) % 4);

      setPosX(currentX => {
        let nextX = currentX + direction * 0.75;
        if (nextX >= 75) {
          setDirection(-1);
          return 75;
        }
        if (nextX <= 15) {
          setDirection(1);
          return 15;
        }
        return nextX;
      });
    }, 180);

    const speechInterval = setInterval(() => {
      setSpeechIndex(prev => (prev + 1) % currentSpeeches.length);
    }, 4000);

    return () => {
      clearInterval(walkInterval);
      clearInterval(speechInterval);
    };
  }, [isActive, direction, currentSpeeches.length]);

  const handleClickCharacter = () => {
    setIsJumping(true);
    setSpeechIndex(0);
    setTimeout(() => setIsJumping(false), 400);
  };

  return (
    <>
      {/* ── 1. 구석탱이 쥐똥만한 활성화 버튼 ── */}
      <button
        type="button"
        onClick={() => {
          pickRandomCharacter();
          setIsActive(true);
          setPosX(25 + Math.random() * 20);
          setDirection(1);
        }}
        title="도트 친구 소환 (꼬부기 or 펭귄 랜덤!)"
        className="fixed bottom-2 right-2 z-[9999] w-3 h-3 rounded-full bg-sky-400/30 hover:bg-sky-500 hover:scale-150 transition-all duration-200 cursor-pointer shadow-xs border border-white/50"
      />

      {/* ── 2. 로그인 화면 바닥을 걸어다니는 도트 캐릭터 & 말풍선 ── */}
      {isActive && (
        <div
          style={{
            left: `${posX}%`,
            bottom: '36px',
            transform: 'translateX(-50%)',
            transition: 'left 0.18s linear'
          }}
          className="fixed z-[9990] flex flex-col items-center select-none cursor-pointer"
          onClick={handleClickCharacter}
          title="${character === 'penguin' ? '사이렌 펭귄' : '썬글라스 꼬부기'} 클릭 시 점프!"
        >
          {/* ── 말풍선 (글자 반전 없음!) ── */}
          <div className="mb-1 animate-bounce duration-700">
            <div className={`bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-3 py-1.5 rounded-2xl shadow-xl border-2 flex items-center gap-1.5 whitespace-nowrap ${
              character === 'penguin' 
                ? 'border-rose-500 text-rose-600 dark:text-rose-400' 
                : 'border-slate-900 dark:border-sky-400 text-slate-900 dark:text-white'
            }`}>
              <span className="text-[11.5px] font-black tracking-tight">
                {currentSpeeches[speechIndex]}
              </span>
            </div>
            {/* 말풍선 꼬리 */}
            <div className={`w-2.5 h-2.5 bg-white dark:bg-slate-900 border-r-2 border-b-2 transform rotate-45 mx-auto -mt-1 shadow-xs ${
              character === 'penguin' ? 'border-rose-500' : 'border-slate-900 dark:border-sky-400'
            }`} />
          </div>

          {/* ── 도트 캐릭터 본체 (몸체만 방향 전환, 부드러운 발밑 그림자) ── */}
          <div 
            style={{ 
              transform: `scaleX(${direction})`,
              transition: 'transform 0.2s ease'
            }}
            className="relative flex items-center justify-center"
          >
            {character === 'penguin' ? (
              <PixelPenguinSprite step={step} isJumping={isJumping} />
            ) : (
              <PixelSquirtleSprite step={step} isJumping={isJumping} />
            )}
          </div>

          {/* 닫기 작은 힌트 */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              setIsActive(false);
            }}
            className="mt-1 text-[8.5px] font-bold text-slate-400 hover:text-slate-700 dark:hover:text-white px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shadow-2xs cursor-pointer"
          >
            들어가기 ✕
          </button>
        </div>
      )}
    </>
  );
}
