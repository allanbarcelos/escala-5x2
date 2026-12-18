import { faBriefcase, faHospital, faHotel, faHouse, faIndustry, faShieldHalved, faStore, faTractor, faTruck, faUtensils } from '../../../components/ui/icons.js';

// Icon per sector id (sectors.json). A sector without one shows no icon.
export const SECTOR_ICONS = {
  comercio: faStore,
  alimentacao: faUtensils,
  saude: faHospital,
  industria: faIndustry,
  servicos: faBriefcase,
  seguranca: faShieldHalved,
  hotelaria: faHotel,
  transporte: faTruck,
  rural: faTractor,
  domestico: faHouse,
};
