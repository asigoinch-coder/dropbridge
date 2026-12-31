export type LangCode =
  | 'es'
  | 'es-419'
  | 'en'
  | 'zh'
  | 'hi'
  | 'fr'
  | 'ar'
  | 'bn'
  | 'pt'
  | 'ru'
  | 'ur'
  | 'id'
  | 'de'
  | 'ja'
  | 'tr'
  | 'ko'
  | 'vi'
  | 'it'
  | 'th'
  | 'pl'
  | 'fa';

export interface LanguageInfo {
  code: LangCode;
  nativeName: string;
  flag: string;
  rtl: boolean;
  numberLocale: string;
}

export const SUPPORTED_LANGUAGES: LanguageInfo[] = [
  { code: 'en', nativeName: 'English', flag: 'EN', rtl: false, numberLocale: 'en-US' },
  { code: 'es', nativeName: 'Español (España)', flag: 'ES', rtl: false, numberLocale: 'es-ES' },
  { code: 'es-419', nativeName: 'Español (Latinoamérica)', flag: 'LA', rtl: false, numberLocale: 'es-MX' },
  { code: 'zh', nativeName: '中文 (简体)', flag: 'ZH', rtl: false, numberLocale: 'zh-CN' },
  { code: 'hi', nativeName: 'हिन्दी', flag: 'HI', rtl: false, numberLocale: 'hi-IN' },
  { code: 'fr', nativeName: 'Français', flag: 'FR', rtl: false, numberLocale: 'fr-FR' },
  { code: 'ar', nativeName: 'العربية', flag: 'AR', rtl: true, numberLocale: 'ar-SA' },
  { code: 'bn', nativeName: 'বাংলা', flag: 'BN', rtl: false, numberLocale: 'bn-BD' },
  { code: 'pt', nativeName: 'Português', flag: 'PT', rtl: false, numberLocale: 'pt-BR' },
  { code: 'ru', nativeName: 'Русский', flag: 'RU', rtl: false, numberLocale: 'ru-RU' },
  { code: 'ur', nativeName: 'اردو', flag: 'UR', rtl: true, numberLocale: 'ur-PK' },
  { code: 'id', nativeName: 'Bahasa Indonesia', flag: 'ID', rtl: false, numberLocale: 'id-ID' },
  { code: 'de', nativeName: 'Deutsch', flag: 'DE', rtl: false, numberLocale: 'de-DE' },
  { code: 'ja', nativeName: '日本語', flag: 'JA', rtl: false, numberLocale: 'ja-JP' },
  { code: 'tr', nativeName: 'Türkçe', flag: 'TR', rtl: false, numberLocale: 'tr-TR' },
  { code: 'ko', nativeName: '한국어', flag: 'KO', rtl: false, numberLocale: 'ko-KR' },
  { code: 'vi', nativeName: 'Tiếng Việt', flag: 'VI', rtl: false, numberLocale: 'vi-VN' },
  { code: 'it', nativeName: 'Italiano', flag: 'IT', rtl: false, numberLocale: 'it-IT' },
  { code: 'th', nativeName: 'ไทย', flag: 'TH', rtl: false, numberLocale: 'th-TH' },
  { code: 'pl', nativeName: 'Polski', flag: 'PL', rtl: false, numberLocale: 'pl-PL' },
  { code: 'fa', nativeName: 'فارسی', flag: 'FA', rtl: true, numberLocale: 'fa-IR' }
];

const LANG_MAP = new Map<LangCode, LanguageInfo>(SUPPORTED_LANGUAGES.map((l) => [l.code, l]));
const STORAGE_LANG_KEY = 'lastbridge_lang';

export interface LocaleBundle {
  ui: Record<string, string>;
  voice: Record<string, string>;
  places?: Record<string, string>;
}

const ES_UI: Record<string, string> = {
  // General & Settings
  settings_language: 'Idioma',
  settings_open_aria: 'Abrir ajustes',
  settings_sound_on: 'Sonido: ON',
  settings_sound_off: 'Sonido: OFF',
  settings_vibrate_on: 'Vibración: ON',
  settings_vibrate_off: 'Vibración: OFF',
  settings_legal: 'Privacidad y legal',
  legal_tag: 'PRIVACIDAD Y LEGAL',
  legal_title: 'PRIVACIDAD Y LICENCIAS',
  legal_privacy_body: 'Dropbridge es 100 % offline: guarda tu progreso, idioma, sonido y vibración solo localmente en tu dispositivo (localStorage). Sin anuncios, sin compras reales, sin SDKs de rastreo y sin enviar datos a servidores externos.',
  legal_licenses_body: 'Motor 3D: Three.js (MIT). Modelos 3D: Quaternius (CC0 1.0). Efectos de sonido: Mixkit (licencia libre). Tipografías locales: Chakra Petch e Inter (SIL OFL 1.1). Narración: síntesis de voz nativa del dispositivo.',
  settings_cinematics: '🎬 Ver cinemáticas',
  settings_admin: 'Modo Admin',
  settings_reset: 'Reiniciar',
  settings_reset_confirm: '¿Reiniciar?',
  mute_aria: 'Silenciar o activar sonido',
  close: 'Cerrar',
  cancel: 'Cancelar',

  // Navigation & Map Chrome
  nav_campaign: 'Campaña',
  nav_shop: 'Tienda',
  nav_comics: 'Cómic',
  nav_galaxy: 'Galaxia',
  comics_title: 'CÓMIC · CAPÍTULOS',
  comics_progress: '{unlocked}/{total}',
  comics_chapter_num: 'CAP. {num}',
  comics_panels_count: '{count} viñetas',
  comics_read_btn: '▶ LEER',
  comics_locked_btn: '🔒 BLOQUEADO',
  comic_ch_intro: 'La Caída de {planet}',
  comic_ch_sector: 'Sector 1 de {planet}',
  comic_ch_sector_nexo: 'Brecha en {planet}',
  comic_ch_alert: 'Alerta en Capital: {planet}',
  comic_ch_lib: 'Liberación de {planet}',
  comic_ch_finale: 'El Fin de {planet}',
  comic_lock_intro: 'Inicia la campaña',
  comic_lock_sector: 'Conquista el Sector 1 de {planet}',
  comic_lock_alert: 'Asalta la capital de {planet}',
  comic_lock_lib: 'Libera {planet}',
  comic_lock_finale: 'Destruye {planet}',
  back_to_globe: '← Planeta 3D',
  galaxy_map_title: 'Mapa Galáctico',
  planet_count_label: '{count} Planetas',
  zones_count_short: '{done}/{total}',
  districts_count: '{done}/{total} Distritos',
  cities_count: '{done}/{total} Ciudades',
  district_label: 'Distrito {num}: {name}',
  district_blue: '✓ Liberado',
  open_zone_btn: '🗺️ ABRIR {zone} (NV.{lvl} · {count} DISTRITOS) →',
  zone_map_title: 'Z{num} · {zone} (Nv.{lvl})',
  zone_badge_attack: '⚠️ ¡Contraataque!',
  zone_badge_defended: '🛡️ Nv.{lvl} Asegurada',
  zone_badge_liberated: '✓ Nv.{lvl} Liberada',
  zone_badge_progress: 'Nv.{lvl} {stars} · {done}/{total} Distritos',
  defense_alert_btn: '⚠️ ¡CONTRAATAQUE EN {zone}! DEFENDER AHORA →',
  planet_destroyed_short: '💥 DESTRUIDO',
  planet_liberated_short: 'LIBERADO',
  planet_core_annihilated: 'Núcleo aniquilado',
  galaxy_status_destroyed: 'Nexo Zero · 💥 Planeta destruido',
  galaxy_status_fast: '{planet} · Salto hiperespacial (⚡)',
  galaxy_btn_destroyed: '💥 NEXO ZERO DESTRUIDO',
  galaxy_btn_locked: '🔒 {planet} BLOQUEADO',
  galaxy_btn_view: '🗺️ VER {planet} →',
  galaxy_btn_fast: '⚡ SALTO RÁPIDO A {planet} →',
  galaxy_btn_travel: '🚀 VIAJAR A {planet} →',
  zone_banner_attack: '⚠️ ¡CAPITAL BAJO ATAQUE!',
  zone_banner_secured: '🛡️ NV.{lvl} {stars} · ASEGURADA',
  zone_banner_default: 'NV.{lvl} {stars} · {label}',
  planet_node_locked: '🔒 Nv.{lvl} {stars}',
  planet_node_base: 'BASE Nv.1 · {done}/{total}',
  planet_node_progress: 'Nv.{lvl} {stars} · {done}/{total}',
  map_capital_badge: '👑 CAPITAL',
  city_sub_capital: 'Capital 👑',
  city_sub_bastion: 'Bastión ■',
  city_sub_boss: 'Jefe {num} ●',
  start_loading: 'CARGANDO MODELOS 3D...',
  start_defend_td: '👑 DEFENDER CAPITAL (TORRES): {zone}',
  start_defend: '🛡️ DEFENDER CAPITAL: {zone}',
  start_conquered: '✅ CONQUISTADO: {city}',
  start_attack: 'ATACAR: {city}',

  // Upgrades
  upg_squad: '+1 Marine',
  upg_damage: '+Daño',
  upg_fireRate: '+Cadencia',
  upg_lvl: 'Nv.{lvl}',
  dock_upgrade_title: 'MEJORAR ESCUADRÓN',
  ad_free_coins_btn: '📺 +{amount} $',

  // HUD
  hud_pts: 'PTS',
  hud_marines: 'MARINES',
  hud_space: 'ESPACIO',
  hud_hyper: '🚀 HIPERES.',
  hud_td_wave: '👑 TD · OL.{wave}/{max}',
  hud_def_lvl: '🛡️ DEF·NV{lvl}',
  hud_bastion_lvl: '👑 NV{lvl}·BASTIÓN',
  hud_boss_lvl: 'NV{lvl}·JEFE {num}',
  hud_fortress_ally: '🛡️ FORTALEZA ALIADA',
  hud_vanguard_outpost: 'PUESTO VANGUARD',
  hud_citadel_enemy: '👑 CIUDADELA CARMESÍ',
  hud_outpost_enemy: 'PUESTO CARMESÍ',
  hud_wave_enemies: '⚠️ OLEADA {wave}/{max} ({left} enemigos)',
  hud_invasion_route: '⚠️ INVASIÓN EN RUTA ({left}/{total})',
  hud_boss_prefix: 'JEFE: {city}',
  hud_energy: 'ENERGÍA',
  hud_shield: '🛡️ ESCUDO',
  hud_heading_to: '🚀 RUMBO A {planet}',
  td_wave_prep: '{entrance} · OL.{wave}/{max} ({sec}s)',
  td_wave_active: '{entrance} · OL.{wave}/{max} ({left})',
  td_start_wave_btn: '▶ OLEADA',

  // Siege Units & TD Structures
  unit_marine: 'Marine',
  unit_shotgunner: 'Escopetero',
  unit_moto: 'Moto',
  unit_heavy: 'Artillero',
  td_barricade: 'Barricada',
  td_gatling: 'Gatling',
  td_cryo: 'Crio',
  td_mortar: 'Mortero',
  entrance_north: 'Puerta Norte',
  entrance_east: 'Puerta Este',
  entrance_west: 'Puerta Oeste',
  entrance_south: 'Puerta Sur',

  // Weapons
  wpn_rifle: 'RIFLE DE PULSO',
  wpn_dual: 'DOBLE PULSO',
  wpn_shotgun: 'ESCOPETA IÓNICA',
  wpn_moto: 'MOTO INTERCEPTORA',
  wpn_minigun: 'CAÑÓN ROTATIVO',
  wpn_laser: 'LÁSER DE PLASMA',

  // Planet Subtitles & Lore & Tiers
  planet_valkar_sub: 'Desierto de los Puentes',
  planet_valkar_lore: 'Conquista las 11 regiones Nv.1–Nv.4 para abrir el Bastión Final: Bastión Orbital (Nv.5).',
  planet_kryos_sub: 'Cinturón Glacial',
  planet_kryos_lore: 'Conquista las 11 regiones sobre el glaciar para abrir el Bastión Final: Corona Kryos (Nv.5).',
  planet_pyros_sub: 'Forja Volcánica',
  planet_pyros_lore: 'Conquista las 11 regiones volcánicas para abrir el Bastión Final: Trono Vulcano (Nv.5).',
  planet_nexo_sub: 'Ciudadela Orbital',
  planet_nexo_lore: 'Conquista las 11 regiones orbitales para abrir el Bastión Final: Cúpula Suprema (Nv.5).',
  tier_1: 'DESEMBARCO',
  tier_2: 'FORTIFICADO',
  tier_3: 'ALTA AMENAZA',
  tier_4: 'ZONA ÉLITE',
  tier_5: 'BASTIÓN FINAL',

  // Shop, Skins & Supplies
  shop_title: 'TIENDA · SKINS Y SUMINISTROS',
  shop_free_coins: 'SUMINISTROS VANGUARD',
  shop_watch_video: 'SOLICITAR SUMINISTROS',
  shop_video_sub: '+{amount} $ gratis · Suministro táctico',
  supply_btn_compact: '+{amount} $ · Suministro',
  supply_btn_full: '+{amount} $ · Pedir suministro',
  shop_coin_packs: 'PACKS DE MONEDAS',
  shop_skins_title: 'SKINS HUMANAS DEL ESCUADRÓN',
  shop_pack_desc: 'Pack de monedas para subir de nivel tu escuadrón',
  shop_badge_popular: 'POPULAR',
  shop_badge_best: 'MEJOR VALOR',
  shop_pack_small: 'Pack Raro',
  shop_pack_medium: 'Cofre Épico',
  shop_pack_large: 'Bóveda Legendaria',
  shop_buy_price: 'COMPRAR · {price} $',
  shop_equip: 'EQUIPAR',
  shop_equipped: '✓ EQUIPADA',
  shop_no_bonus: 'Sin bonificador',
  shop_featured: '★ TOP',
  rarity_common: 'COMÚN',
  rarity_rare: 'RARA',
  rarity_epic: 'ÉPICA',
  rarity_legendary: 'LEGENDARIA',
  skin_vanguard_name: 'Vanguard Clásico',
  skin_vanguard_tag: 'Infantería humana estándar',
  skin_vanguard_bonus: 'Estándar',
  skin_dune_name: 'Comando Duna',
  skin_dune_tag: 'Pañuelo táctico y camuflaje árido',
  skin_dune_bonus: '+20% Daño en Valkar-IV',
  skin_glacial_name: 'Espectro Glacial',
  skin_glacial_tag: 'Cuello térmico y blindaje polar',
  skin_glacial_bonus: '+20% Daño en Kryos-9',
  skin_crimson_name: 'Operaciones Carmesí',
  skin_crimson_tag: 'Visor nocturno cuádruple y aletas rojas',
  skin_crimson_bonus: '+20% Daño en Pyros-Prime',
  skin_quantum_name: 'Ronin Cuántico',
  skin_quantum_tag: 'Cresta neón y katana de energía',
  skin_quantum_bonus: '+20% Daño en Nexo Zero',
  skin_golden_name: 'Comandante Dorado',
  skin_golden_tag: 'Capa imperial carmesí y oro real',
  skin_golden_bonus: '+50% Daño en TODOS los mapas',
  iap_tag: '🛒 TIENDA OFICIAL · PAGO SIMULADO',
  iap_disclaimer: 'Modo demo local: no se realiza ningún cobro real.',
  iap_confirm: 'CONFIRMAR COMPRA',

  // Victory / Game Over / Ad / Passive Vault
  victory_title: 'VICTORIA',
  victory_stats: 'Vanguardia: {squad} · Puntos: {score}',
  victory_next_btn: 'SIGUIENTE CIUDAD',
  victory_map_btn: 'MAPA TÁCTICO',
  victory_badge_default: '¡CIUDAD CONQUISTADA!',
  victory_badge_space: '🚀 ¡ATERRIZAJE EN {planet}!',
  victory_badge_planet: '👑 ¡PLANETA CONQUISTADO — ES TUYO!',
  victory_badge_defense: '🛡️ ¡REGIÓN ASEGURADA!',
  victory_badge_cap_attack: '⚠️ ¡CAPITAL TOMADA — DEFENSA DE TORRES!',
  victory_badge_zone_attack: '⚠️ ¡ZONA CAPTURADA — CONTRAATAQUE!',
  victory_badge_citadel: '🏰 ¡CIUDADELA LIBERADA!',
  victory_badge_boss: '🤖 ¡JEFE DERROTADO!',
  gameover_badge: 'ESCUADRÓN CAÍDO',
  gameover_title: 'DERROTA',
  gameover_stats: 'Avance: {pct}% · Puntos: {score}',
  gameover_retry: 'REINTENTAR CIUDAD',
  gameover_map: 'VOLVER AL MAPA',
  ad_tag: '📦 SUMINISTRO VANGUARD',
  ad_title: 'TRANSMITIENDO SUMINISTROS',
  ad_reward_desc: 'Recompensa: +{amount} monedas',
  ad_countdown: 'Recompensa en {sec}s...',
  ad_countdown_done: '¡Recompensa lista!',
  ad_cancel: 'Cancelar',
  passive_tag: '🏦 TRIBUTO PLANETARIO',
  passive_rate_desc: '{done}/{total} zonas conquistadas · +{rate} monedas/h',
  passive_time_label: 'Acumulado: {mins}m / 60m (máx. 1h)',
  passive_available: 'MONEDAS DISPONIBLES',
  passive_collect_x3: '⚡ BONO TÁCTICO ×3 (+{amount} $)',
  passive_collect: '💰 RECOGER (+{amount} $)',

  // Cinematics, Landing & Boss Intro
  landing_skip: 'Toca para saltar ›',
  landing_tag_capital: '👑 ESPACIOPUERTO CAPITAL',
  landing_sub_capital: 'Aproximación a la capital',
  landing_tag_camp: '⛺ CAMPO MILITAR',
  landing_sub_camp: 'Descendiendo a base táctica',
  landing_tag_wilderness: '🚀 DESEMBARCO INICIAL',
  landing_sub_wilderness: 'Entrando en territorio hostil',
  cine_breach_tag: '💥 BRECHA ABIERTA',
  cine_breach_sub: '¡ASALTO AL NÚCLEO DE {planet}!',
  cine_boss_dead_tag: '👑 SOBERANO DERROTADO',
  cine_boss_dead_sub: '¡{planet} CAE — NÚCLEO DESTRUIDO!',
  cine_cap_assault_tag: '👑 ASALTO A LA CAPITAL',
  cine_cap_assault_sub: 'OBJETIVO DECISIVO · CONQUISTA {planet}',
  cine_city_assault_tag: '⚔️ ASALTO A LA CIUDAD',
  cine_city_assault_sub: 'Destruye la fortaleza enemiga y toma el sector',
  cine_defense_tag: '🎺 ¡CONTRAATAQUE ENEMIGO!',
  cine_defense_title: '¡EL ENEMIGO NOS ATACA!',
  cine_defense_sub: 'Defiende {zone} — ¡Resiste el asalto!',
  cine_war_tag: '👑 GUERRA FINAL POR {planet}',
  cine_war_title: '¡GUERRA POR LA CAPITAL!',
  cine_war_sub: 'El enemigo avanza desde el horizonte — ¡Defiende las puertas!',
  boss_stamp_final: '👑 JEFE FINAL DE PLANETA 👑',
  boss_stamp_normal: '⚠ AMENAZA DETECTADA',
  boss_sub_valkar_final: 'SEÑOR DE LA ARENA · JEFE FINAL DE PLANETA',
  boss_sub_kryos_final: 'TIRANO DEL GLACIAR · JEFE FINAL DE PLANETA',
  boss_sub_pyros_final: 'SEÑOR DEL MAGMA · JEFE FINAL DE PLANETA',
  boss_name_nexo_final: 'NÚCLEO CERO',
  boss_sub_nexo_final: 'MATRIZ SUPREMA · JEFE FINAL',
  boss_sub_mortar: 'MISILES ORBITALES · ¡ESQUIVA LOS IMPACTOS!',
  boss_sub_shielder: 'ESCUDO AEGIS · ¡ROMPE LAS BARRERAS!',
  boss_sub_default: 'ASALTO PLASMA · {city} NV.{lvl}',
  boss_shields_hud: ' · ESCUDOS {left}/{total}',
  boss_toast_hit: '💥 ¡IMPACTO!',
  boss_toast_shield_broken: '💥 ¡ESCUDO DESTRUIDO!',
  boss_toast_core_exposed: '⚡ ¡NÚCLEO EXPUESTO!',
  boss_toast_arm_broken: '💥 ¡BRAZO DESTRUIDO!',
  boss_toast_shields_recharge: '🔄 ¡ESCUDOS RECARGADOS!',

  // Admin Panel & Cinematics Reel
  admin_tag: '🛠️ MODO ADMINISTRADOR',
  admin_title: 'SELECTOR DE PRUEBAS',
  admin_planet: 'Planeta',
  admin_region: 'Zona / Nivel',
  admin_city: 'Distrito y Ciudad',
  admin_mode: 'Modo a probar',
  admin_td_entrance: 'Puerta de la Capital (TD)',
  admin_boss_type: 'Arquetipo de Jefe',
  admin_autolevel: 'Nivelar mejoras automáticamente para esta fase',
  admin_launch: '🚀 LANZAR PRUEBA',
  admin_unlock_all: '🔓 Desbloquear todo',
  admin_sim_hour: '⏱️ +1h Bóveda',
  admin_restore: '↩️ Restaurar',
  admin_return_map: '🗺️ Volver al Mapa',
  reel_01: '1/16 · Cómic Intro (8 viñetas)',
  reel_02: '2/16 · Llegada 3D: Yermo (Valkar-IV)',
  reel_03: '3/16 · Aterrizaje 3D: Campo Militar (Valkar-IV)',
  reel_04: '4/16 · Aterrizaje 3D: Capital (Kryos-9)',
  reel_05: '5/16 · Jefe Normal (Valkar-IV)',
  reel_06: '6/16 · Asalto 3D: Ciudad (Valkar-IV)',
  reel_07: '7/16 · Asalto 3D: Capital (Valkar-IV)',
  reel_08: '8/16 · Brecha en la Puerta (Valkar-IV)',
  reel_09: '9/16 · Jefe Final de Planeta (Pyros-Prime)',
  reel_10: '10/16 · Muerte del Soberano (Valkar-IV)',
  reel_11: '11/16 · Contraataque: Trompeta (Kryos-9)',
  reel_12: '12/16 · Guerra Final: Intro TD (Pyros-Prime)',
  reel_13: '13/16 · Cómic 1er Sector (Valkar-IV)',
  reel_14: '14/16 · Cómic Alerta Capital (Kryos-9)',
  reel_15: '15/16 · Cómic Liberación (Pyros-Prime)',
  reel_16: '16/16 · Cómic Final: Nexo Zero Destruido (8)',

  // Tutorials
  tut_runner_label: 'GUÍA AL ESCUADRÓN · DESLIZA',
  tut_postgame_tag: 'ARSENAL VANGUARD',
  tut_postgame_title: '¡REFORZAD EL ESCUADRÓN!',
  tut_postgame_chips: '🛡️ +1 Marine|💥 +Potencia|⚡ +Cadencia',
  tut_postgame_ok: '✓ RECIBIDO',
  tut_siege_tag: 'BRECHA EN EL BASTIÓN',
  tut_siege_title: '¡ASALTO AL NÚCLEO ENEMIGO!',
  tut_siege_chips: '⚡ Energía|1–4 Refuerzos|🏰 Demolición',
  tut_siege_ok: '▶ ¡A LA CARGA!',
  tut_td_tag: 'DEFENSA DE LA CAPITAL',
  tut_td_title: '¡FORTIFICA LOS ACCESOS!',
  tut_td_chips: '⚙️ Chatarra|1–4 Torres|🛡️ Protege el núcleo',
  tut_td_ok: '▶ ¡A DEFENDER!',
  tut_exit_tag: 'TRANSMISIÓN DEL MANDO',
  tut_exit_title: 'TERRITORIO RECONQUISTADO',
  tut_exit_chips: '🟦 Sector aliado|🔓 Nuevas rutas',
  tut_exit_ok: '✓ ENTENDIDO',
  tut_district_tag: 'CENTRO DE MANDO',
  tut_district_title: '¡AVANCE EN EL FRENTE!',
  tut_district_chips: '🟦 Liberado|● Comandantes|■ Bastión',
  tut_district_ok: '▶ CONTINUAR OFENSIVA',
  tut_planet_tag: 'ÓRBITA TÁCTICA',
  tut_planet_title: '¡PRIMER SECTOR LIBERADO!',
  tut_planet_chips: '🟦 Zona aliada|🟥 Frente activo|👑 Capital',
  tut_planet_ok: '▶ SIGUIENTE INFORME',
  tut_zone_passive_tag: 'INGRESOS DE ZONA',
  tut_zone_passive_title: '¡TESORO DE ZONA ACTIVO!',
  tut_zone_passive_chips: '🏦 Ingreso pasivo|⏱️ Hasta 1 h|⚡ ×3 Suministros',
  tut_zone_passive_ok: '✓ RECIBIDO',
  tut_galaxy_passive_tag: 'TRIBUTO GALÁCTICO',
  tut_galaxy_passive_title: '¡FINANCIA LA CAMPAÑA!',
  tut_galaxy_passive_chips: '🪐 Mundos libres|💰 Tributo pasivo|🚀 Viaja y cobra',
  tut_galaxy_passive_ok: '✓ A SUS ÓRDENES',
  tut_fast_tag: 'SALTO HIPERESPACIAL',
  tut_fast_title: '¡VIAJE RÁPIDO DIRECTO!',
  tut_fast_chips: '⚡ Salto directo|🚀 Sin escalas|💰 Recoge tributos',
  tut_fast_ok: '✓ ENTENDIDO',
  tut_galaxy_tag: 'PUENTE ESTELAR',
  tut_galaxy_title: '¡MUNDO LIBERADO!',
  tut_galaxy_chips: '👑 Valkar-IV libre|🚀 Salto orbital|🌍 Kryos-9',
  tut_galaxy_ok: '✓ FIJAR RUMBO',

  // Toasts
  toast_nexo_destroyed: '💥 Nexo Zero ha sido destruido',
  toast_free_upgrade: '⚡ ¡MEJORA TÁCTICA! {label}',
  toast_free_coins: '📦 +{amount} MONEDAS RECIBIDAS',
  toast_skin_equipped: '🛡️ SKIN EQUIPADA: {name}',
  toast_skin_missing: '💰 Te faltan {amount} $ para {name}',
  toast_skin_unlocked: '✨ SKIN DESBLOQUEADA: {name}',
  toast_coins_added: '💰 +{amount} $ AÑADIDAS',
  toast_zone_already_done: '✅ Esta zona ya está conquistada',
  toast_sim_hour: '⏱️ +1h acumulada en bóvedas planetarias',
  toast_need_zone: '⚠️ Conquista al menos 1 zona para generar monedas',
  toast_restored: '↩️ Partida original restaurada',
  toast_unlocked_all: '🔓 Todos los planetas y zonas desbloqueados',
  toast_galaxy_freed: '👑 ¡NEXO ZERO DESTRUIDO! GALAXIA LIBERADA',
  toast_planet_freed: '👑 ¡{planet} ES TUYO! GALAXIA LIBERADA',
  toast_space_win: '🚀 ¡DESEMBARCO EN {planet}! (+{bonus} $)',
  toast_space_heading: '🚀 RUMBO A {planet} — ¡ESQUIVA ASTEROIDES!',
  toast_asteroid_hit: '💥 ¡IMPACTO DE ASTEROIDE! ESCUDO {hull}/{max}',
  toast_bridge_cleared: '🏁 ¡PUENTE DESPEJADO! AVANZANDO AL BASTIÓN...',
  toast_defense_won: '🛡️ ¡CONTRAATAQUE REPELIDO! REGIÓN ASEGURADA',
  toast_enemy_attacks: '🎺 ¡EL ENEMIGO NOS ATACA EN {zone}!',
  toast_capital_failed: '💀 ¡ASALTO A LA CAPITAL FALLIDO! VUELVE A INTENTARLO',
  toast_salvage: '💰 +{amount} MONEDAS DE BOTÍN',
  toast_td_defend: '🚪 ¡DEFIENDE {entrance} — {planet}!',
  toast_td_wave_go: '⚡ ¡OLEADA LANZADA! (+10 ⚙️)',
  toast_td_need_scrap: '⚙️ Necesitas {cost} de chatarra',
  toast_td_need_repair: '⚙️ Necesitas {cost} para reparar',
  toast_td_max: '⭐ {label} AL MÁXIMO (NV.3)',
  toast_td_need_upgrade: '⚙️ Necesitas {cost} para mejorar',
  toast_td_upgraded: '⬆️ {label} NV.{lvl}',
  toast_td_new_front: '🚪 ¡NUEVO FRENTE: {entrance}! (+{refund} ⚙️)',

  // Victory / Game Over / Stats / Upgrade tooltips / Ads
  victory_stat_squad: 'Vanguardia:',
  victory_stat_score: 'Puntos:',
  gameover_stat_progress: 'Avance:',
  victory_explore: '🗺️ EXPLORAR {planet}',
  victory_defend_td: '👑 ¡DEFENDER LA CAPITAL (TORRES)!',
  victory_defend: '🛡️ ¡DEFENDER LA CAPITAL!',
  victory_next_district: 'SIGUIENTE DISTRITO',
  victory_next_zone: 'SIGUIENTE ZONA',
  victory_next_planet: '🌌 VIAJAR AL SIGUIENTE PLANETA',
  gameover_badge_space: '💥 ¡NAVE DAÑADA POR ASTEROIDES!',
  gameover_badge_defense: '⚠️ ¡CAPITAL PERDIDA! RECUPÉRALA',
  gameover_retry_space: 'REINTENTAR VIAJE',
  gameover_retry_defense: 'RECONQUISTAR CAPITAL',
  gameover_prog_space: 'Viaje al {pct}%',
  gameover_prog_defense: 'Quedaban {left} enemigos',
  gameover_prog_bastion: 'Bastión al {pct}%',
  gameover_prog_boss: 'Jefe al {pct}%',
  upg_tooltip_buy: 'Mejorar por {cost} monedas',
  upg_tooltip_ad: 'Sin monedas ({cost}) · Solicitar suministro para subir a Nv.{lvl}',
  ad_free_upg_desc: 'Mejora gratis: {name} (Nv.{cur} → Nv.{next})',
  ad_free_coins_desc: '+{amount} monedas gratis',
  ad_tribute_x3_desc: 'Tributo ×3: +{amount} monedas',
  ad_fast_travel_desc: 'Viaje rápido directo a {planet} (sin escalas)',

  // Lock notices, Map canvas labels & City prefixes
  lock_nexo_destroyed: '💥 Nexo Zero ha sido destruido — la galaxia está a salvo',
  lock_planet: '🔒 Conquista todas las regiones y el 👑 Bastión Final de {planet} para viajar',
  lock_zone_final: '👑 {zone} (Bastión Final) bloqueado · Conquista antes las regiones Nv.1–Nv.4 ({done}/{total})',
  lock_zone_adj: '🔒 {zone} (Nv.{lvl}) bloqueada · Conquista una zona contigua primero',
  lock_dist_final: '🔒 {dist} bloqueado · Conquista los otros {count} distritos del Bastión Final primero',
  lock_dist_adj: '🔒 {dist} bloqueado · Conquista las 3 ciudades de un distrito contiguo primero',
  planet_node_attack: '⚠️ ¡ATAQUE! {name}',
  planet_node_owned: '👑 {name} · TUYO',
  planet_node_final_lock: '👑 🔒 FINAL · {done}/{total}',
  planet_node_final_open: '👑 FINAL · {done}/{total}',
  zone_base_label: 'BASE',
  zone_defend_cap: '⚠️ DEFENDER 👑',
  zone_defend_short: '⚠️ DEFENDER',
  city_prefix_outpost: 'Puesto',
  city_prefix_viaduct: 'Viaducto',
  city_prefix_bastion: 'Bastión',

  // Admin panel options & preview
  admin_preview_cur: 'Nivel actual: +1 Marine Nv.{sq} · +Daño Nv.{dmg} · +Cadencia Nv.{rof}',
  admin_preview_auto: 'Auto: +1 Marine Nv.{sq} ({sqCount}👥) · Daño Nv.{dmg} ({dmgPct}%) · Cadencia Nv.{rof} ({rofPct}%)',
  admin_mode_runner: '🏃 Carrera completa (+ Jefe / Asedio)',
  admin_mode_boss: '🤖 Duelo directo contra Jefe',
  admin_mode_siege: '🏰 Asedio directo (Bastión / Ciudadela)',
  admin_mode_defense: '🛡️ Defensa de Zona (Carretera)',
  admin_mode_capital_td: '👑 Defensa Capital (Torres TD)',
  admin_mode_space_travel: '🚀 Viaje Espacial (Minijuego Nave)',
  admin_mode_landing_wilderness: '🎬 Cinemática: Llegada (Yermo)',
  admin_mode_landing_camp: '🎬 Cinemática: Aterrizaje (Campo Militar)',
  admin_mode_landing_capital: '🎬 Cinemática: Aterrizaje (Capital)',
  admin_mode_intro_comic: '📖 Cómic Intro (8 viñetas)',
  admin_mode_sector_comic: '📖 Cómic 1er Sector (4 viñetas)',
  admin_mode_capital_gauntlet: '👑 Capital Completa (Carrera→Puerta→Jefe→TD)',
  admin_mode_planet_boss: '👑 Jefe Final de Planeta (Intro Épica)',
  admin_mode_capital_alert_comic: '📖 Cómic Alerta Capital (4 viñetas)',
  admin_mode_capital_victory_comic: '📖 Cómic Liberación Planeta (6 viñetas)',
  admin_mode_finale_comic: '📖 Cómic Final: Nexo Zero Destruido (8 viñetas)',
  admin_boss_auto: '🎲 Según campaña (automático)',
  admin_boss_striker: '⚡ Centinela (Ráfagas Plasma)',
  admin_boss_mortar: '🚀 Artillero (Misiles con Marcador)',
  admin_boss_brawler: '👊 Demoledor (Puños + Brazos Rompibles)',
  admin_boss_shielder: '🛡️ Baluarte (Escudos Rompibles)',
  admin_boss_sweeper: '🔦 Rayo Prisma (Láser de Barrido)',

  // Bosses, Combat, Traps & Remaining Toasts
  boss_name_valkar_final: 'EMPERADOR VALKAR',
  boss_name_kryos_final: 'SOBERANO CRIOGÉNICO',
  boss_name_pyros_final: 'TITÁN INFERNAL',
  boss_arch_mortar: 'ARTILLERO',
  boss_arch_brawler: 'DEMOLEDOR',
  boss_arch_shielder: 'BALUARTE',
  boss_arch_sweeper: 'RAYO PRISMA',
  boss_arch_striker: 'CENTINELA',
  boss_sub_brawler: 'PUÑOS RECTOS · ¡ROMPE SUS BRAZOS!',
  boss_sub_sweeper: 'LÁSER DE BARRIDO · ¡BUSCA COBERTURA!',
  boss_arms_hud: ' · BRAZOS {left}/{total}',
  boss_exposed_hud: ' · ¡EXPUESTO!',
  boss_mortar_hud: ' · ARTILLERO',
  boss_laser_hud: ' · LÁSER',
  boss_toast_punch: '👊 ¡IMPACTO!',
  boss_toast_laser: '⚡ ¡LÁSER!',
  boss_toast_missile: '🚀 ¡IMPACTO!',
  boss_toast_break_arms: '🛡️ ¡ROMPE LOS BRAZOS PRIMERO!',
  toast_td_barricade_broken: '💥 ¡BARRICADA DESTRUIDA!',
  toast_capital_lost: '⚠️ ¡CAPITAL PERDIDA! ZONA BLOQUEADA',
  toast_capital_abandoned: '⚠️ ¡CAPITAL ABANDONADA Y PERDIDA!',
  toast_citadel_intro: '👑 ¡CIUDADELA: {city}!',
  toast_tribute_x3: '📺 ¡TRIBUTO ×3! +{amount} $',
  toast_gate_broken: '💥 ¡PUERTA DESTRUIDA! ¡ENTREN EN LA CIUDAD!',
  toast_planet_unlocked: '👑 ¡{planet} ES TUYO! {next} DESBLOQUEADO',
  toast_planet_yours: '👑 ¡{planet} ES TUYO!',
  toast_bonus_marines: '🔥 +3 MARINES · +20% DAÑO',
  toast_siege_final: '👑 ¡ASEDIO FINAL: {city}!',
  toast_siege_city: '⚔️ ¡ASEDIO: {city}!',
  toast_trap_mine: '💥 ¡MINA!',
  toast_trap_ice: '❄️ ¡TÉMPANO DE HIELO!',
  toast_trap_geyser: '🌋 ¡GÉISER DE MAGMA!',
  toast_trap_lava: '🌋 ¡FOSA DE LAVA!',
  toast_trap_rotlaser: '⚡ ¡LÁSER ROTATIVO!',
  toast_trap_axe: '🪓 ¡HACHA GLACIAL!',
  toast_trap_plasma: '⚡ ¡ARCO DE PLASMA!',
  toast_trap_laser: '⚡ ¡LÁSER!',
  toast_trap_saw: '⚙️ ¡SIERRA!',
  barrel_marines: '+{amount} MARINES'
};

const ES_VOICE: Record<string, string> = {
  intro_p1: 'Durante generaciones, Valkar-IV fue un mundo de paz, vida y esperanza.',
  intro_p2: 'Pero un día, el cielo ardió en rojo. Cientos de naves enemigas cayeron sobre nosotros.',
  intro_p3: 'Nadie estaba preparado para una invasión así. El miedo lo paralizó todo.',
  intro_p4: 'Arrasaron las ciudades sin piedad. Solo quedaba huir para sobrevivir.',
  intro_p5: 'La humanidad abandonó su hogar rumbo al vacío del espacio.',
  intro_p6: 'Las máquinas extendieron su guerra a cada planeta del sistema.',
  intro_p7: 'En la estación Vanguard, los generales trazaron el plan de contraataque.',
  intro_p8: 'Ha llegado la hora de volver. Empezaremos recuperando Valkar-IV.',
  sector_valkar_p1: 'El primer sector de Valkar-IV es nuestro. Las tropas celebran la victoria.',
  sector_valkar_p2: 'Tres cruceros aliados descienden de la órbita con refuerzos.',
  sector_valkar_p3: 'Los ingenieros levantan nuestra primera base militar en la superficie.',
  sector_valkar_p4: 'El mando prepara el avance sobre el resto del planeta.',
  sector_kryos_p1: 'El frente glaciar de Kryos-9 ha caído. La moral de la escuadra se dispara.',
  sector_kryos_p2: 'La flota aliada atraviesa la tormenta de hielo con suministros.',
  sector_kryos_p3: 'Nuestras tropas construyen un puesto fortificado sobre el glaciar.',
  sector_kryos_p4: 'Los generales fijan los objetivos para liberar el mundo helado.',
  sector_pyros_p1: 'Hemos tomado el primer bastión de Pyros-Prime entre cenizas y lava.',
  sector_pyros_p2: 'Tres naves de apoyo cruzan el cielo volcánico hacia nuestra posición.',
  sector_pyros_p3: 'La base militar resiste el calor extremo mientras se prepara la ofensiva.',
  sector_pyros_p4: 'El asalto final a los sectores volcánicos está en marcha.',
  sector_nexo_p1: 'Primera brecha en Nexo Zero. La fortaleza de las máquinas empieza a ceder.',
  sector_nexo_p2: 'Los refuerzos Vanguard irrumpen por la órbita de la ciudadela.',
  sector_nexo_p3: 'Aseguramos nuestra primera base en pleno territorio enemigo.',
  sector_nexo_p4: 'El mando traza la ruta final hacia el Núcleo Cero.',
  alert_valkar_p1: 'La capital ha caído. Los soldados celebran el triunfo en las calles.',
  alert_valkar_p2: '¡Alerta! El cielo vuelve a teñirse de rojo. El enemigo contraataca.',
  alert_valkar_p3: '¡Todos a sus puestos defensivos! No podemos perder esta ciudad.',
  alert_valkar_p4: 'El pelotón sale en formación para defender la entrada.',
  alert_kryos_p1: 'El soberano de Kryos-9 ha sido derrotado. Victoria en la capital helada.',
  alert_kryos_p2: '¡Cuidado! Naves enemigas emergen entre las nubes de hielo.',
  alert_kryos_p3: '¡A las torretas! Hay que resistir la oleada a toda costa.',
  alert_kryos_p4: 'Las escuadras corren hacia las puertas antes del impacto.',
  alert_pyros_p1: 'La capital volcánica es nuestra. Un respiro tras la batalla.',
  alert_pyros_p2: '¡Atención! Cápsulas enemigas caen desde el cielo ardiente.',
  alert_pyros_p3: '¡Defended la línea! Esta ciudad no volverá a caer.',
  alert_pyros_p4: 'Los marines se despliegan en los accesos de Pyros-Prime.',
  lib_valkar_p1: 'Entre el humo de la batalla, el estandarte de la humanidad se alza en Valkar-IV.',
  lib_valkar_p2: 'Cientos de naves de colonos regresan por fin a su hogar.',
  lib_valkar_p3: 'Los primeros equipos comienzan a reconstruir la capital.',
  lib_valkar_p4: 'Pero la guerra no termina aquí. El mando apunta al siguiente mundo.',
  lib_valkar_p5: 'Los soldados regresan a las naves de desembarco.',
  lib_valkar_p6: 'La flota despega rumbo a Kryos-9.',
  lib_kryos_p1: 'La bandera humana ondea al fin sobre el hielo de Kryos-9.',
  lib_kryos_p2: 'Las naves civiles entran en órbita para repoblar el planeta.',
  lib_kryos_p3: 'La vida vuelve a brillar bajo las cúpulas de la capital.',
  lib_kryos_p4: 'El alto mando señala el próximo objetivo: el mundo volcánico.',
  lib_kryos_p5: 'Las tropas embarcan preparadas para el calor extremo.',
  lib_kryos_p6: 'Próxima parada: Pyros-Prime.',
  lib_pyros_p1: 'Pyros-Prime ha sido liberado. El estandarte brilla sobre la ceniza.',
  lib_pyros_p2: 'Flotas de ciudadanos llegan para dar una nueva vida al planeta.',
  lib_pyros_p3: 'Las ciudades se reconstruyen con energía limpia.',
  lib_pyros_p4: 'Solo queda un enemigo en pie: el planeta natal de las máquinas.',
  lib_pyros_p5: 'Toda la flota corre hacia el asalto definitivo.',
  lib_pyros_p6: 'Rumbo final: Nexo Zero.',
  finale_p1: 'El Núcleo Cero colapsa. Una onda de energía desgarra el corazón de la ciudadela.',
  finale_p2: 'Nexo Zero estalla en mil pedazos mientras las naves Vanguard escapan de la explosión.',
  finale_p3: 'En cada mundo liberado, las máquinas caen y se apagan para siempre.',
  finale_p4: 'De vuelta en Valkar-IV, el cielo por fin es azul. La flota regresa en paz.',
  finale_p5: 'Esta vez no hay miedo. Solo esperanza en los ojos de quienes nunca dejaron de creer.',
  finale_p6: 'Gracias a tu mando, el hogar está a salvo y la paz tiene nombre propio.',
  finale_p7: 'Tres mundos libres unidos por rutas de luz, dejando atrás las cenizas de Nexo Zero.',
  finale_p8: 'La humanidad vuelve a caminar unida. Gracias por luchar, Comandante.',
  tut_runner_controls: 'Desliza el dedo a izquierda o derecha para guiar al escuadrón y esquivar obstáculos.',
  tut_postgame_upgrades: 'El botín de batalla está listo, Comandante. Invierte tus créditos abajo para reforzar el próximo asalto.',
  tut_siege_basics: 'Los reactores recargan energía. Despliega escuadras abajo y reduce su bastión a escombros.',
  tut_exit_to_map: 'La línea enemiga ha cedido. Abre el Mapa Táctico abajo para trazar la siguiente ofensiva.',
  tut_district_unlocked: 'Las rutas vecinas han quedado expuestas. Toma cada distrito conectado y repele su contraataque para asegurar la zona.',
  tut_planet_regions: 'Ya tenemos nuestra primera base en el planeta. Rota el globo y libera las zonas cercanas hasta asaltar la capital enemiga.',
  tut_zone_passive: 'Cada zona liberada reactiva su industria y genera créditos de forma pasiva. Toca la bóveda dorada arriba para recoger el tributo.',
  tut_td_basics: 'El enemigo avanza hacia la capital, Comandante. Elige una torre o barricada abajo y toca una casilla verde para construirla antes de la oleada.',
  tut_galaxy_travel: 'La flota espera órdenes, Comandante. Fija rumbo al siguiente planeta y atraviesa el cinturón de asteroides para abrir un nuevo frente.',
  tut_galaxy_passive: 'Tus planetas conquistados siguen generando créditos de forma pasiva, Comandante. Viaja de vuelta a ellos desde el Mapa Galáctico para recoger su tributo.',
  tut_galaxy_fast_travel: 'El vuelo normal solo llega a planetas contiguos, Comandante. Para saltar directo a mundos lejanos sin pasar por los intermedios, usa el botón de Salto Rápido.'
};

export const ES_LOCALE_BUNDLE: LocaleBundle = { ui: ES_UI, voice: ES_VOICE };

const bundleCache = new Map<LangCode, LocaleBundle>([
  ['es', ES_LOCALE_BUNDLE],
  ['es-419', ES_LOCALE_BUNDLE]
]);
const listeners = new Set<(lang: LangCode) => void>();
let currentLang: LangCode = 'es';
let initialized = false;

function isValidLang(raw: string | null | undefined): raw is LangCode {
  if (!raw) return false;
  return LANG_MAP.has(raw as LangCode);
}

function detectInitialLang(): LangCode {
  try {
    const rawParam = new URLSearchParams(window.location.search).get('lang')?.toLowerCase();
    if (rawParam) {
      if (rawParam === 'es-419') return 'es-419';
      if (isValidLang(rawParam)) return rawParam;
      const prefix = rawParam.slice(0, 2);
      if (prefix === 'es' && rawParam.length > 2 && rawParam !== 'es-es') return 'es-419';
      if (isValidLang(prefix)) return prefix;
    }
  } catch {}
  try {
    const saved = localStorage.getItem(STORAGE_LANG_KEY);
    if (isValidLang(saved)) return saved;
  } catch {}
  try {
    const candidates = navigator.languages?.length ? navigator.languages : [navigator.language];
    for (const c of candidates) {
      const low = c?.toLowerCase();
      if (!low) continue;
      if (low === 'es' || low === 'es-es') return 'es';
      if (low.startsWith('es-')) return 'es-419';
      const prefix = low.slice(0, 2);
      if (isValidLang(prefix)) return prefix;
    }
  } catch {}
  return 'en';
}

async function loadBundle(lang: LangCode): Promise<LocaleBundle> {
  const cached = bundleCache.get(lang);
  if (cached) return cached;
  try {
    const res = await fetch(`./locales/${lang}.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as Partial<LocaleBundle>;
    const bundle: LocaleBundle = {
      ui: data.ui ?? {},
      voice: data.voice ?? {},
      places: data.places ?? {}
    };
    bundleCache.set(lang, bundle);
    return bundle;
  } catch {
    return ES_LOCALE_BUNDLE;
  }
}

export async function initI18n(): Promise<LangCode> {
  if (initialized) return currentLang;
  initialized = true;
  const detected = detectInitialLang();
  await setLanguage(detected, false);
  return currentLang;
}

export async function setLanguage(lang: LangCode, persist = true): Promise<void> {
  const safe: LangCode = isValidLang(lang) ? lang : 'en';
  await loadBundle(safe);
  currentLang = safe;
  if (persist) {
    try {
      localStorage.setItem(STORAGE_LANG_KEY, safe);
    } catch {}
  }
  const info = getCurrentLanguageInfo();
  document.documentElement.lang = info.code;
  document.documentElement.dir = info.rtl ? 'rtl' : 'ltr';
  applyDomTranslations();
  for (const fn of listeners) {
    try {
      fn(safe);
    } catch {}
  }
}

export function getCurrentLang(): LangCode {
  return currentLang;
}

export function getCurrentLanguageInfo(): LanguageInfo {
  return LANG_MAP.get(currentLang) ?? LANG_MAP.get('es')!;
}

export function onLanguageChange(fn: (lang: LangCode) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function t(key: string, vars?: Record<string, string | number>): string {
  const bundle = bundleCache.get(currentLang);
  let str = bundle?.ui[key] ?? ES_UI[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}

export function tVoice(clipId: string): string {
  const bundle = bundleCache.get(currentLang);
  return bundle?.voice[clipId] ?? ES_VOICE[clipId] ?? '';
}

export function formatNum(n: number): string {
  return n.toLocaleString(getCurrentLanguageInfo().numberLocale);
}

export function tPlace(rawName: string): string {
  const bundle = bundleCache.get(currentLang);
  const mapped = bundle?.places?.[rawName];
  if (mapped) return mapped;
  if (rawName.startsWith('Base ')) {
    return `${t('zone_base_label')} ${tPlace(rawName.slice(5))}`;
  }
  return rawName;
}

export function localizeCityName(rawName: string): string {
  if (rawName.startsWith('Puesto ')) {
    return `${t('city_prefix_outpost')} ${tPlace(rawName.slice(7))}`;
  }
  if (rawName.startsWith('Viaducto ')) {
    return `${t('city_prefix_viaduct')} ${tPlace(rawName.slice(9))}`;
  }
  if (rawName.startsWith('Bastión ')) {
    return `${t('city_prefix_bastion')} ${tPlace(rawName.slice(8))}`;
  }
  return tPlace(rawName);
}

export function applyDomTranslations(root: ParentNode = document): void {
  const nodes = root.querySelectorAll<HTMLElement>('[data-i18n]');
  for (const el of nodes) {
    const key = el.dataset.i18n;
    if (key) el.textContent = t(key);
  }
  const ariaNodes = root.querySelectorAll<HTMLElement>('[data-i18n-aria]');
  for (const el of ariaNodes) {
    const key = el.dataset.i18nAria;
    if (key) el.setAttribute('aria-label', t(key));
  }
  const titleNodes = root.querySelectorAll<HTMLElement>('[data-i18n-title]');
  for (const el of titleNodes) {
    const key = el.dataset.i18nTitle;
    if (key) el.setAttribute('title', t(key));
  }
}
