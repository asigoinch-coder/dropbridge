import type { PlanetId } from './campaign';
import valkarAlert1 from '../assets/capital_comic/valkar_alert_p1.svg';
import valkarAlert2 from '../assets/capital_comic/valkar_alert_p2.jpg';
import valkarAlert3 from '../assets/capital_comic/valkar_alert_p3.svg';
import valkarAlert4 from '../assets/capital_comic/valkar_alert_p4.jpg';
import kryosAlert1 from '../assets/capital_comic/kryos_alert_p1.svg';
import kryosAlert2 from '../assets/capital_comic/kryos_alert_p2.svg';
import kryosAlert3 from '../assets/capital_comic/kryos_alert_p3.svg';
import kryosAlert4 from '../assets/capital_comic/kryos_alert_p4.svg';
import pyrosAlert1 from '../assets/capital_comic/pyros_alert_p1.svg';
import pyrosAlert2 from '../assets/capital_comic/pyros_alert_p2.svg';
import pyrosAlert3 from '../assets/capital_comic/pyros_alert_p3.svg';
import pyrosAlert4 from '../assets/capital_comic/pyros_alert_p4.svg';

import valkarLib1 from '../assets/capital_comic/valkar_lib_p1.svg';
import valkarLib2 from '../assets/capital_comic/valkar_lib_p2.svg';
import valkarLib3 from '../assets/capital_comic/valkar_lib_p3.svg';
import valkarLib4 from '../assets/capital_comic/valkar_lib_p4.svg';
import valkarLib5 from '../assets/capital_comic/valkar_lib_p5.svg';
import valkarLib6 from '../assets/capital_comic/valkar_lib_p6.svg';
import kryosLib1 from '../assets/capital_comic/kryos_lib_p1.svg';
import kryosLib2 from '../assets/capital_comic/kryos_lib_p2.svg';
import kryosLib3 from '../assets/capital_comic/kryos_lib_p3.svg';
import kryosLib4 from '../assets/capital_comic/kryos_lib_p4.svg';
import kryosLib5 from '../assets/capital_comic/kryos_lib_p5.svg';
import kryosLib6 from '../assets/capital_comic/kryos_lib_p6.svg';
import pyrosLib1 from '../assets/capital_comic/pyros_lib_p1.svg';
import pyrosLib2 from '../assets/capital_comic/pyros_lib_p2.svg';
import pyrosLib3 from '../assets/capital_comic/pyros_lib_p3.svg';
import pyrosLib4 from '../assets/capital_comic/pyros_lib_p4.svg';
import pyrosLib5 from '../assets/capital_comic/pyros_lib_p5.svg';
import pyrosLib6 from '../assets/capital_comic/pyros_lib_p6.svg';

export type CapitalComicPlanetId = Exclude<PlanetId, 'nexo'>;

export const CAPITAL_ALERT_PANELS: Record<CapitalComicPlanetId, [string, string, string, string]> = {
  valkar: [valkarAlert1, valkarAlert2, valkarAlert3, valkarAlert4],
  kryos: [kryosAlert1, kryosAlert2, kryosAlert3, kryosAlert4],
  pyros: [pyrosAlert1, pyrosAlert2, pyrosAlert3, pyrosAlert4]
};

export const CAPITAL_VICTORY_PANELS: Record<
  CapitalComicPlanetId,
  [string, string, string, string, string, string]
> = {
  valkar: [valkarLib1, valkarLib2, valkarLib3, valkarLib4, valkarLib5, valkarLib6],
  kryos: [kryosLib1, kryosLib2, kryosLib3, kryosLib4, kryosLib5, kryosLib6],
  pyros: [pyrosLib1, pyrosLib2, pyrosLib3, pyrosLib4, pyrosLib5, pyrosLib6]
};
