import type { PlanetId } from './campaign';
import valkarP1 from '../assets/sector_comic/valkar_p1.jpg';
import valkarP2 from '../assets/sector_comic/valkar_p2.jpg';
import valkarP3 from '../assets/sector_comic/valkar_p3.jpg';
import valkarP4 from '../assets/sector_comic/valkar_p4.jpg';
import kryosP1 from '../assets/sector_comic/kryos_p1.jpg';
import kryosP2 from '../assets/sector_comic/kryos_p2.jpg';
import kryosP3 from '../assets/sector_comic/kryos_p3.jpg';
import kryosP4 from '../assets/sector_comic/kryos_p4.jpg';
import pyrosP1 from '../assets/sector_comic/pyros_p1.jpg';
import pyrosP2 from '../assets/sector_comic/pyros_p2.jpg';
import pyrosP3 from '../assets/sector_comic/pyros_p3.jpg';
import pyrosP4 from '../assets/sector_comic/pyros_p4.jpg';
import nexoP1 from '../assets/sector_comic/nexo_p1.jpg';
import nexoP2 from '../assets/sector_comic/nexo_p2.jpg';
import nexoP3 from '../assets/sector_comic/nexo_p3.jpg';
import nexoP4 from '../assets/sector_comic/nexo_p4.jpg';

export const SECTOR_COMIC_PANELS: Record<PlanetId, [string, string, string, string]> = {
  valkar: [valkarP1, valkarP2, valkarP3, valkarP4],
  kryos: [kryosP1, kryosP2, kryosP3, kryosP4],
  pyros: [pyrosP1, pyrosP2, pyrosP3, pyrosP4],
  nexo: [nexoP1, nexoP2, nexoP3, nexoP4]
};
