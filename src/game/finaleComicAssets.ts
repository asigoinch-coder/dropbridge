import introPanel1 from '../assets/intro/panel_1.jpg';
import finaleP1 from '../assets/finale_comic/finale_p1.jpg';
import finaleP2 from '../assets/finale_comic/finale_p2.svg';
import finaleP3 from '../assets/finale_comic/finale_p3.svg';
import finaleP4 from '../assets/finale_comic/finale_p4.svg';
import finaleP5 from '../assets/finale_comic/finale_p5.svg';
import finaleP6 from '../assets/finale_comic/finale_p6.svg';
import finaleP7 from '../assets/finale_comic/finale_p7.svg';

// shortcut: finale_p2..p7 use widescreen SVGs and finale_p8 reuses intro/panel_1.jpg because image-generator quota returned 429; swap with generated JPGs once quota resets.
export const FINALE_COMIC_PANELS: string[] = [
  finaleP1,
  finaleP2,
  finaleP3,
  finaleP4,
  finaleP5,
  finaleP6,
  finaleP7,
  introPanel1
];
