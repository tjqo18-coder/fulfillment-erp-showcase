// joyrideConfig.js
// Configuration for React Joyride onboarding tutorial
// Follow the UI/UX guidelines from AGENTS.md

export const joyrideSteps = [
  {
    target: '.dashboard-card', // adjust selector to a prominent dashboard element
    content: '여기는 대시보드입니다. KPI 지표를 한눈에 확인할 수 있어요.',
    placement: 'bottom',
  },
  {
    target: '.sidebar-menu-permissions', // permission menu in sidebar
    content: '이 메뉴에서 권한을 관리할 수 있습니다.',
    placement: 'right',
  },
  {
    target: '.orders-page', // orders page main container
    content: '주문/출고 관리 화면입니다. 2P 풀필먼트 주문을 확인하세요.',
    placement: 'top',
  },
  {
    target: '.inventory-page', // inventory page main container
    content: '재고·입고 현황을 확인하고 조정할 수 있습니다.',
    placement: 'top',
  },
  {
    target: '.admin-page', // admin page main container
    content: '관리자 페이지에서 새로운 메뉴를 추가하고 권한을 설정합니다.',
    placement: 'top',
  },
];
