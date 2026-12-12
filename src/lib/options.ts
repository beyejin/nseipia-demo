// 포케코로 유니버스 AI 아이템 메이커 > Single Mode > New Order 화면의 선택지 (2026-12-08 확인)
export const STYLES = [
  "Cute Style", "Gothic", "Lolita", "Cyberpunk", "Street Style",
  "Feminine", "Classic", "Steampunk", "Fantasy",
] as const;

export const MATERIALS = [
  "Lace", "Denim", "Velvet", "Satin", "Tulle",
  "Leather", "Knit", "Sequins", "Vinyl", "Fur",
] as const;

export const MOTIFS_1 = [
  "Universe", "Heart", "Polka Dot", "Sparkle", "Crystal", "Musical Note", "Zodiac",
  "Star", "Moon", "Cloud", "Darkness", "Rainbow", "Thunder", "Raindrop", "Snowflake",
  "Gem", "Clock", "Ribbon", "Clover", "Candy", "Crown", "Tiara", "Candle", "Key",
  "Balloon", "Shell", "Gear", "Party",
] as const;

export const MOTIFS_2 = [
  "Dog", "Cat", "Rabbit", "Bear", "Polar Bear", "Bird", "Chicken", "Chick", "Panda",
  "Squirrel", "Penguin", "Lion", "Tiger", "Fox", "Owl", "Mouse", "Hamster", "Hedgehog",
  "Pegasus", "Unicorn", "Dragon (Small)", "Dragon (Large)", "Turtle", "Dolphin", "Fish",
  "Whale", "Sea Slug", "Jellyfish", "Shark", "Octopus", "Frog", "Butterfly", "Bee",
  "Strawberry", "Apple", "Grapes", "Peach", "Mandarin Orange", "Pineapple", "Lemon",
  "Watermelon", "Ice Cream", "Sushi", "Donut", "Macaron", "Cake", "Chocolate", "Rose",
  "Sunflower", "Cherry Blossom", "Tulip", "Leaf", "Mushroom", "Egg", "Fairy", "Angel",
  "Demon", "Flower", "Checks",
] as const;

export const SLOTS = [
  { key: "style", label: "스타일", options: STYLES },
  { key: "material", label: "소재", options: MATERIALS },
  { key: "motif1", label: "모티프 1", options: MOTIFS_1 },
  { key: "motif2", label: "모티프 2", options: MOTIFS_2 },
] as const;

export type SlotKey = (typeof SLOTS)[number]["key"];

// 만들 부위. 게임 실루엣 목록은 아직 확인 전이라 큰 분류만 둡니다.
export const PARTS = ["상의", "하의", "원피스, 드레스", "아우터", "신발", "모자, 헤어 장식"] as const;

// 주문 재료로 넣을 수 있는 이미지 수: 원하는 아이템 사진 1장 + 게임에서 모은 캡처 3~4장.
export const MAX_IMAGES = 5;

// 게임 Custom Keywords 칸 조건: 공백 포함 200자, 영어 또는 일본어만 (12-12 태웅 확인).
export const KEYWORD_MAX = 200;
