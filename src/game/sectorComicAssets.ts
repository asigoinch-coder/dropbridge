import type { PlanetId } from './campaign';
import valkarP1 from '../assets/sector_comic/valkar_p1.svg';
import valkarP2 from '../assets/sector_comic/valkar_p2.svg';
import valkarP3 from '../assets/sector_comic/valkar_p3.svg';
import valkarP4 from '../assets/sector_comic/valkar_p4.svg';
import kryosP1 from '../assets/sector_comic/kryos_p1.svg';
import kryosP2 from '../assets/sector_comic/kryos_p2.svg';
import kryosP3 from '../assets/sector_comic/kryos_p3.svg';
import kryosP4 from '../assets/sector_comic/kryos_p4.svg';
import pyrosP1 from '../assets/sector_comic/pyros_p1.svg';
import pyrosP2 from '../assets/sector_comic/pyros_p2.svg';
import pyrosP3 from '../assets/sector_comic/pyros_p3.svg';
import pyrosP4 from '../assets/sector_comic/pyros_p4.svg';
import nexoP1 from '../assets/sector_comic/nexo_p1.svg';
import nexoP2 from '../assets/sector_comic/nexo_p2.svg';
import nexoP3 from '../assets/sector_comic/nexo_p3.svg';
import nexoP4 from '../assets/sector_comic/nexo_p4.svg';

export const SECTOR_COMIC_PANELS: Record<PlanetId, [string, string, string, string]> = {
  valkar: [valkarP1, valkarP2, valkarP3, valkarP4],
  kryos: [kryosP1, kryosP2, kryosP3, kryosP4],
  pyros: [pyrosP1, pyrosP2, pyrosP3, pyrosP4],
  nexo: [nexoP1, nexoP2, nexoP3, nexoP4]
};
