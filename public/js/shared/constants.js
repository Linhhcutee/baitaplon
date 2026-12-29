/**
 * shared/constants.js
 * Hằng số dùng chung cho cả Server Node.js và Client Browser (online/offline).
 * Mọi chỉnh sửa cân bằng kinh tế nên bắt đầu từ file này.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.AVT_CONSTANTS = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const WORLD_WIDTH = 2200;
  const WORLD_HEIGHT = 1500;
  const MAX_PLAYERS = 100;

  // Các khu vực trong thị trấn Avatar 2D
  const ZONES = {
    farm: {
      id: 'farm',
      name: 'Nông Trại',
      shortName: 'Nông trại',
      icon: '🌾',
      color: '#4f9a44',
      x: 80, y: 120, w: 660, h: 560,
      spawn: { x: 410, y: 540 },
      desc: 'Trồng trọt, chăn nuôi lấy nguyên liệu & khai thác AVT'
    },
    restaurant: {
      id: 'restaurant',
      name: 'Quán Ăn Phố Cổ',
      shortName: 'Quán ăn',
      icon: '🍜',
      color: '#d96b38',
      x: 780, y: 120, w: 640, h: 520,
      spawn: { x: 1100, y: 520 },
      desc: 'Chế biến nông sản, phục vụ thực khách, tăng danh tiếng'
    },
    finance: {
      id: 'finance',
      name: 'Sàn Tài Chính',
      shortName: 'Tài chính',
      icon: '📈',
      color: '#2d6a8e',
      x: 1460, y: 120, w: 660, h: 560,
      spawn: { x: 1790, y: 540 },
      desc: 'Chứng khoán, tiền số (Coin), Vàng 9999 & chỉ số vĩ mô'
    },
    token: {
      id: 'token',
      name: 'Tháp Token Hóa',
      shortName: 'Token hóa',
      icon: '🪙',
      color: '#b8860b',
      x: 140, y: 800, w: 860, h: 560,
      spawn: { x: 570, y: 980 },
      desc: 'Cung tổng 1 tỷ AVT, halving tăng độ khó, đốt coin & RWA'
    },
    entertainment: {
      id: 'entertainment',
      name: 'Khu Giải Trí & Hồ Câu',
      shortName: 'Giải trí',
      icon: '🎡',
      color: '#2b8a82',
      x: 1080, y: 780, w: 1020, h: 580,
      spawn: { x: 1580, y: 1000 },
      desc: 'Câu cá, Vòng quay may mắn, Đoán xu Cao/Thấp & Giao lưu'
    }
  };

  // Cây trồng (nông trại)
  const CROPS = {
    wheat: {
      id: 'wheat', name: 'Lúa mì', icon: '🌾',
      seedCost: 25, sellPrice: 62, growSec: 18, xp: 8, avtReward: 0.45,
      color: '#eab308', levelReq: 1
    },
    tomato: {
      id: 'tomato', name: 'Cà chua', icon: '🍅',
      seedCost: 55, sellPrice: 135, growSec: 32, xp: 14, avtReward: 0.85,
      color: '#dc2626', levelReq: 1
    },
    strawberry: {
      id: 'strawberry', name: 'Dâu tây', icon: '🍓',
      seedCost: 120, sellPrice: 295, growSec: 52, xp: 24, avtReward: 1.6,
      color: '#e11d48', levelReq: 2
    },
    coffee: {
      id: 'coffee', name: 'Cà phê Robusta', icon: '☕',
      seedCost: 260, sellPrice: 640, growSec: 80, xp: 40, avtReward: 3.1,
      color: '#78350f', levelReq: 3
    },
    grape: {
      id: 'grape', name: 'Nho Hoàng Kim', icon: '🍇',
      seedCost: 520, sellPrice: 1320, growSec: 120, xp: 70, avtReward: 5.8,
      color: '#9333ea', levelReq: 4
    },
    mushroom: {
      id: 'mushroom', name: 'Nấm Linh Chi', icon: '🍄',
      seedCost: 980, sellPrice: 2600, growSec: 165, xp: 115, avtReward: 10.5,
      color: '#b45309', levelReq: 6
    }
  };

  // Vật nuôi
  const ANIMALS = {
    chicken: {
      id: 'chicken', name: 'Gà ta', icon: '🐔',
      cost: 420, produceId: 'egg', produceName: 'Trứng gà', produceIcon: '🥚',
      produceSec: 35, sellPrice: 110, xp: 12, avtReward: 0.65
    },
    cow: {
      id: 'cow', name: 'Bò sữa', icon: '🐄',
      cost: 1600, produceId: 'milk', produceName: 'Sữa tươi', produceIcon: '🥛',
      produceSec: 60, sellPrice: 360, xp: 30, avtReward: 2.1
    }
  };

  // Cá câu được ở Hồ Giải Trí
  const FISH = {
    carp: { id: 'carp', name: 'Cá chép', icon: '🐟', sellPrice: 95, weight: 40, xp: 10, rarity: 'Thường' },
    salmon: { id: 'salmon', name: 'Cá hồi', icon: '🐠', sellPrice: 240, weight: 28, xp: 20, rarity: 'Khá hiếm' },
    lobster: { id: 'lobster', name: 'Tôm hùm', icon: '🦞', sellPrice: 680, weight: 18, xp: 45, rarity: 'Hiếm' },
    golden: { id: 'golden', name: 'Cá rồng vàng', icon: '🐡', sellPrice: 1950, weight: 6, xp: 120, rarity: 'Cực hiếm' }
  };

  // Thực đơn quán ăn (chế biến từ nông sản/cá để tăng biên lợi nhuận)
  const RECIPES = {
    salad: {
      id: 'salad', name: 'Salad Cà Chua Tươi', icon: '🥗',
      ingredients: { tomato: 1, wheat: 1 },
      price: 340, cookSec: 12, xp: 18, rep: 2, avtReward: 1.2
    },
    breadEgg: {
      id: 'breadEgg', name: 'Bánh Mì Ốp La', icon: '🥖',
      ingredients: { wheat: 2, egg: 1 },
      price: 420, cookSec: 14, xp: 22, rep: 3, avtReward: 1.5
    },
    smoothie: {
      id: 'smoothie', name: 'Sinh Tố Dâu Sữa', icon: '🥤',
      ingredients: { strawberry: 1, milk: 1 },
      price: 980, cookSec: 18, xp: 38, rep: 5, avtReward: 2.9
    },
    icedCoffee: {
      id: 'icedCoffee', name: 'Cà Phê Sữa Đá Phố Cổ', icon: '🧋',
      ingredients: { coffee: 1, milk: 1 },
      price: 1580, cookSec: 20, xp: 52, rep: 7, avtReward: 4.5
    },
    grilledFish: {
      id: 'grilledFish', name: 'Cá Hồi Nướng Bơ', icon: '🍽️',
      ingredients: { salmon: 1, tomato: 1 },
      price: 1050, cookSec: 22, xp: 44, rep: 6, avtReward: 3.3
    },
    grapeTea: {
      id: 'grapeTea', name: 'Trà Nho Đế Vương', icon: '🍷',
      ingredients: { grape: 1, strawberry: 1 },
      price: 2950, cookSec: 28, xp: 85, rep: 12, avtReward: 8.2
    },
    royalSoup: {
      id: 'royalSoup', name: 'Súp Linh Chi Tôm Hùm', icon: '🍲',
      ingredients: { mushroom: 1, lobster: 1 },
      price: 6800, cookSec: 36, xp: 160, rep: 22, avtReward: 18.0
    }
  };

  // Danh mục tài sản tài chính mô phỏng sát thực tế
  const MARKET_ASSETS = [
    // Chứng khoán (Stocks)
    { id: 'AVF', name: 'Avatar Farm Corp', sector: 'Nông nghiệp', type: 'stock', basePrice: 48.5, vol: 0.011, drift: 0.00018, dividendApr: 0.042, color: '#16a34a' },
    { id: 'BIST', name: 'Phố Cổ Bistro JSC', sector: 'F&B', type: 'stock', basePrice: 72.0, vol: 0.013, drift: 0.00022, dividendApr: 0.036, color: '#ea580c' },
    { id: 'BANK', name: 'GreenCity Bank', sector: 'Tài chính', type: 'stock', basePrice: 36.2, vol: 0.009, drift: 0.00015, dividendApr: 0.055, color: '#0284c7' },
    { id: 'TECH', name: 'SkyTech AI', sector: 'Công nghệ', type: 'stock', basePrice: 142.8, vol: 0.018, drift: 0.00032, dividendApr: 0.012, color: '#4f46e5' },
    { id: 'ENER', name: 'SolarWind Energy', sector: 'Năng lượng', type: 'stock', basePrice: 54.0, vol: 0.014, drift: 0.00020, dividendApr: 0.038, color: '#0d9488' },
    { id: 'LUX', name: 'Crown Luxury Group', sector: 'Bán lẻ', type: 'stock', basePrice: 210.5, vol: 0.015, drift: 0.00019, dividendApr: 0.028, color: '#b45309' },

    // Tiền mã hóa (Crypto / Coins)
    { id: 'BTC', name: 'BitCoin', sector: 'Layer 1', type: 'crypto', basePrice: 92400, vol: 0.024, drift: 0.00035, dividendApr: 0, color: '#f59e0b' },
    { id: 'ETH', name: 'Ethereum', sector: 'Smart Contract', type: 'crypto', basePrice: 3420, vol: 0.028, drift: 0.00030, dividendApr: 0.032, color: '#6366f1' },
    { id: 'SOL', name: 'Solana', sector: 'High-TPS', type: 'crypto', basePrice: 218.5, vol: 0.036, drift: 0.00042, dividendApr: 0.05, color: '#14b8a6' },
    { id: 'DOGE', name: 'DogeMeme', sector: 'Meme Coin', type: 'crypto', basePrice: 0.34, vol: 0.052, drift: 0.00020, dividendApr: 0, color: '#d97706' },
    { id: 'AVT', name: 'Avatar Token (Native)', sector: 'GameFi 1B Cap', type: 'crypto', basePrice: 12.5, vol: 0.031, drift: 0.00028, dividendApr: 0.06, color: '#059669' },

    // Vàng & Hàng hóa (Gold / Safe-haven)
    { id: 'XAU', name: 'Vàng 9999 (SJC)', sector: 'Kim loại quý', type: 'gold', basePrice: 2680, vol: 0.0065, drift: 0.00016, dividendApr: 0, color: '#ca8a04' }
  ];

  // Thông số Tokenomics tổng cung 1 tỷ
  const TOKENOMICS = {
    TOTAL_SUPPLY: 1_000_000_000, // Cố định vĩnh viễn: 1 tỷ AVT
    EPOCH_SIZE: 100_000_000,     // Mỗi 100 triệu AVT phát hành -> tăng 1 Epoch (halving & khó hơn)
    ALLOCATIONS: {
      miningPool: { label: 'Thưởng Nông trại / Quán ăn / Giải trí', pct: 50, cap: 500_000_000, color: '#16a34a' },
      stakingPool: { label: 'Quỹ Staking & Cổ tức hệ sinh thái', pct: 20, cap: 200_000_000, color: '#0284c7' },
      liquidityPool: { label: 'Thanh khoản & Tạo lập thị trường', pct: 15, cap: 150_000_000, color: '#0d9488' },
      treasuryPool: { label: 'Quỹ bình ổn chống lạm phát', pct: 10, cap: 100_000_000, color: '#d97706' },
      teamPool: { label: 'Phát triển nền tảng (khóa 4 năm)', pct: 5, cap: 50_000_000, color: '#64748b' }
    },
    BASE_TRADE_FEE: 0.003,       // 0.3% phí giao dịch
    BASE_BURN_SHARE: 0.40,       // 40% phí giao dịch được đốt vĩnh viễn
    TOKENIZE_FEE_RATE: 0.025,    // 2.5% phí token hóa tài sản (đốt vào Burn Pool)
    INFLATION_TARGET: 0.028      // Mục tiêu lạm phát năm: 2.8%
  };

  // Danh mục Tài sản trong game có thể Token hóa (RWA)
  const RWA_TEMPLATES = [
    {
      id: 'deed_farm',
      name: 'Sổ Đất Nông Trại Hạng S',
      icon: '📜',
      symbol: 'dFARM',
      mintCoinCost: 3500,
      mintAvtCost: 120,
      dividendPerCycle: 95,
      avtDividend: 0.4,
      maxSupply: 50000,
      desc: 'Chứng thư quyền sử dụng đất màu mỡ, tăng 8% tốc độ cây trồng & nhận cổ tức nông nghiệp.'
    },
    {
      id: 'equity_bistro',
      name: 'Cổ Phần Quán Ăn Phố Cổ',
      icon: '🏪',
      symbol: 'eBIST',
      mintCoinCost: 8500,
      mintAvtCost: 280,
      dividendPerCycle: 245,
      avtDividend: 1.0,
      maxSupply: 25000,
      desc: 'Token hóa doanh thu chuỗi quán ăn, trả cổ tức tự động theo chu kỳ & giảm 10% phí chế biến.'
    },
    {
      id: 'pass_plaza',
      name: 'Thẻ Doanh Thu Khu Giải Trí',
      icon: '🎡',
      symbol: 'pPLAZ',
      mintCoinCost: 15000,
      mintAvtCost: 480,
      dividendPerCycle: 440,
      avtDividend: 1.8,
      maxSupply: 10000,
      desc: 'Hưởng chia sẻ phí đốt từ Vòng quay may mắn, Đoán xu & dịch vụ Hồ câu cá.'
    },
    {
      id: 'vault_gold',
      name: 'Chứng Chỉ Vàng Ký Quỹ',
      icon: '🥇',
      symbol: 'gAVT',
      mintCoinCost: 22000,
      mintAvtCost: 650,
      dividendPerCycle: 320,
      avtDividend: 2.6,
      maxSupply: 5000,
      desc: 'Tài sản phòng thủ chống lạm phát, tự động điều chỉnh lợi tức theo chỉ số giá vàng XAU & CPI.'
    }
  ];

  // Tùy chọn ngoại hình Avatar
  const AVATAR_OPTIONS = {
    skin: ['#f9d7c0', '#f0c29e', '#d9a074', '#b87d56'],
    hair: ['#2c221e', '#5c3c24', '#b45309', '#1f2937', '#be123c', '#0f766e'],
    shirt: ['#e76f51', '#2a9d8f', '#264653', '#e9c46a', '#3b82f6', '#dc2626', '#16a34a'],
    hat: ['none', 'straw', 'cap', 'chef', 'crown']
  };

  return {
    WORLD_WIDTH,
    WORLD_HEIGHT,
    MAX_PLAYERS,
    ZONES,
    CROPS,
    ANIMALS,
    FISH,
    RECIPES,
    MARKET_ASSETS,
    TOKENOMICS,
    RWA_TEMPLATES,
    AVATAR_OPTIONS
  };
});
