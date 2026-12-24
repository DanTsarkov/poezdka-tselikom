export type Mode = 'train' | 'plane' | 'bus' | 'etrain';
export type Svc = 'paw' | 'snow' | 'wifi' | 'plug' | 'wc' | 'bed' | 'food' | 'bag' | 'ticket' | 'refund';
export type Dir = 'there' | 'back';
export type Level = 'mini' | 'three' | 'four';

export interface Party { adults: number; kids: number[] }

/** Что человек попросил в комментарии: разобрал ИИ, учитывает код. */
export interface Wishes {
  pet?: boolean;
  noNightTransfer?: boolean;
  directOnly?: boolean;
  avoid?: Mode[];
  breakfast?: boolean;
  departAfter?: number;   // час, раньше которого не выезжать
  arriveBefore?: number;  // час, позже которого не приезжать
  backAfter?: number;     // то же для обратной дороги
  backBefore?: number;
  summary?: string[];     // что поняли, словами
  missed?: string[];      // что учесть не умеем
}

export interface Query {
  from: string; to: string;
  out: string; ret: string;          // даты выезда туда и обратно, YYYY-MM-DD
  party: Party;
  modes: Mode[];
  transfers: boolean;
  budget?: number;
  comment?: string;
}

/** Класс вагона или тариф. Цена на всю компанию. */
export interface Choice {
  id: string; name: string; price: number; svc: Svc[];
  ref: Record<string, unknown>;      // что отдать в create_checkout_link; { url } для готовых ссылок
  scarce?: boolean;                  // мест может не хватить на всех
}
export interface Hop { dep: string; arr: string; from: string; to: string; name: string; dur: number }

/** Один билет. Внутри может быть несколько рейсов (стыковка по одному билету). */
export interface Leg {
  id: string; mode: Mode; name: string;
  dep: string; arr: string; dur: number;
  from: string; to: string; cityFrom: string; cityTo: string;
  group: string; choices: Choice[]; hops: Hop[];
  rating?: string;
  alts?: Leg[];                      // чем заменить этот билет в пути с пересадкой
  stay?: Leg;                        // рейс на следующий день, если остаться в городе пересадки
}
export interface Way { id: string; title: string; legs: Leg[]; best?: boolean; custom?: boolean }

export interface RoadResult { ways: Way[]; from: string; to: string; at: string; notes: string[]; late?: Mode[] }   // late: Туту не успел ответить
export interface RoadPart { mode?: Mode; ways: Way[]; from: string; to: string }

export interface Rate { price: number; freeUntil?: string; room: string; ref: Record<string, unknown> }
export interface Hotel {
  id: string; level: Level; name: string; stars: number; rating: number; reviews: number;
  place: string; address: string; photo?: string;
  url: string;                       // страница отеля на Туту с выбранными датами
  checkIn: string; checkOut: string;
  plain?: Rate; breakfast?: Rate;
  pets: 'yes' | 'ask' | 'no';
  earlyNote?: string;
  draft?: boolean;                   // взят из списка Туту, номера и цену ещё не проверили
}
export interface HotelResult { hotels: Hotel[]; city: string; in: string; out: string; nights: number; at: string; partial?: boolean }   // partial: поиск ещё идёт

export interface Source { title: string; url: string }
export interface Cafe { name: string; level: FoodLevel; check: number; note: string; src?: number }
export type FoodLevel = 'low' | 'mid' | 'high';
export interface FoodInfo {
  levels: Record<FoodLevel, { b: number; l: number; d: number }>;
  cafes: Cafe[]; sources: Source[]; at: string;
}
export interface CityInfo {
  transit: string; fare: number; taxi: number; taxiArrival: number;
  car?: number; parking?: number; tip?: string; sources: Source[]; at: string;
}
export interface FunItem { id: string; name: string; note: string; price: number; src?: number }
export interface FunInfo { items: FunItem[]; sources: Source[]; at: string }

/** Выбор человека. */
export interface Road { way: string; picks: Record<string, string[]> }
export interface State {
  there: Road; back: Road;
  hotel: Level; breakfast: boolean; pet: boolean;
  food: FoodLevel; city: CityWay; fun: string[]; funKept: string[];
  inc: Record<Part, boolean>;        // что входит в сумму; дорога или отель есть всегда
}
export type Part = 'road' | 'stay' | 'food' | 'city';
export type CityWay = 'walk' | 'metro' | 'taxi' | 'car';

export interface Data {
  party: Party;
  dates?: { out: string; ret: string };   // даты из формы: по ним считаем, когда дорога выключена или ещё не найдена
  seeking?: boolean;                      // дорогу ещё ищем
  there: Way[]; back: Way[];
  hotels: Record<string, HotelResult>;
  food?: FoodInfo; city?: CityInfo; fun?: FunInfo;
}
