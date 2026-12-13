import { AppLanguage } from '../../core/i18n/translations';
import { ProfileActivityItem } from '../../core/models/auth.models';

const DEVICE_EN_MAP: Record<string, string> = {
  'Perfil Web': 'Web Profile',
  'Interfaz Glassmorphism': 'Glassmorphism UI',
  Seguridad: 'Security',
  'Gestión Usuarios': 'User Management',
  'Presupuesto Cloud': 'Cloud Budget',
  'Radar FinOps': 'FinOps Radar',
  'Motor FinOps': 'FinOps Engine',
};

const EXACT_ACTION_EN_MAP: Record<string, string> = {
  'Registro de cuenta en plataforma': 'Account registered on platform',
  'Inicio de sesión verificado': 'Verified sign-in',
  'Alta e inicio de sesión inicial': 'Initial account sync & sign-in',
  'Actualización de perfil': 'Profile updated',
  'Preferencias visuales actualizadas': 'Visual preferences updated',
  'Cambio de rol de acceso': 'Access role changed',
  'Alta de usuario en plataforma': 'User created on platform',
  'Edición de usuario': 'User edited',
  'Habilitación de usuario': 'User enabled',
  'Deshabilitación de usuario': 'User disabled',
  'Eliminación de usuario': 'User deleted',
  'Presupuesto Cloud actualizado': 'Cloud Budget updated',
  'Gasto Cloud registrado': 'Cloud spend recorded',
  'Partida Cloud eliminada': 'Cloud spend item removed',
  'Crédito / asignación agregada': 'Credit / allocation added',
};

const STATUS_EN_MAP: Record<string, string> = {
  PENDIENTE: 'Pending',
  EN_PROGRESO: 'In progress',
  RESUELTO: 'Resolved',
};

const STATUS_ES_MAP: Record<string, string> = {
  PENDIENTE: 'Pendiente',
  EN_PROGRESO: 'En progreso',
  RESUELTO: 'Resuelto',
};

const FREQ_EN_MAP: Record<string, string> = {
  Mensual: 'Monthly',
  Trimestral: 'Quarterly',
  Anual: 'Annual',
};

function translateAction(action: string, lang: AppLanguage): string {
  if (lang !== 'en') {
    return action;
  }
  if (EXACT_ACTION_EN_MAP[action]) {
    return EXACT_ACTION_EN_MAP[action];
  }
  const analysisMatch = /^Análisis FinOps ejecutado \((.+)\)$/.exec(action);
  if (analysisMatch) {
    return `FinOps analysis executed (${analysisMatch[1]})`;
  }
  const remMatch = /^Remediación hallazgo #(\d+)$/.exec(action);
  if (remMatch) {
    return `Finding #${remMatch[1]} remediation`;
  }
  return action;
}

function translateDevice(device: string, lang: AppLanguage): string {
  if (lang !== 'en') {
    return device;
  }
  return DEVICE_EN_MAP[device] ?? device;
}

function translateDetail(detail: string, lang: AppLanguage): string {
  if (lang !== 'en') {
    const statusOnlyMatch = /^(Análisis .+? actualizado a estado )([A-Z_]+)$/.exec(detail);
    if (statusOnlyMatch) {
      return `${statusOnlyMatch[1]}${STATUS_ES_MAP[statusOnlyMatch[2]] ?? statusOnlyMatch[2]}`;
    }
    return detail;
  }

  let match: RegExpExecArray | null;

  if ((match = /^Cuenta registrada en MySQL para (.+)$/.exec(detail))) {
    return `Account registered in MySQL for ${match[1]}`;
  }
  if ((match = /^Sesión sincronizada con AWS Cognito \((.+)\)$/.exec(detail))) {
    return `Session synced with AWS Cognito (${match[1]})`;
  }
  if ((match = /^Usuario sincronizado por primera vez \((.+)\)$/.exec(detail))) {
    return `User synced for the first time (${match[1]})`;
  }
  if ((match = /^Datos actualizados para (.+) \((USD|EUR|MXN)\)$/.exec(detail))) {
    return `Profile details updated for ${match[1]} (${match[2]})`;
  }
  if ((match = /^Tema (dark|light) • Acento ([^•]+) • (USD|EUR|MXN) • (ES|EN)$/.exec(detail))) {
    return `Theme ${match[1]} • Accent ${match[2].trim()} • ${match[3]} • ${match[4]}`;
  }
  if ((match = /^Tema (dark|light) • Acento ([^•]+) • (USD|EUR|MXN)$/.exec(detail))) {
    return `Theme ${match[1]} • Accent ${match[2].trim()} • ${match[3]}`;
  }
  if ((match = /^Rol cambiado a (.+)$/.exec(detail))) {
    return `Role changed to ${match[1]}`;
  }
  if ((match = /^Se creó a (.+) \((.+)\)$/.exec(detail))) {
    return `Created ${match[1]} (${match[2]})`;
  }
  if ((match = /^Se actualizó a (.+) \((.+)\)$/.exec(detail))) {
    return `Updated ${match[1]} (${match[2]})`;
  }
  if ((match = /^(.+) ahora está (habilitado|deshabilitado)$/.exec(detail))) {
    const state = match[2] === 'habilitado' ? 'enabled' : 'disabled';
    return `${match[1]} is now ${state}`;
  }
  if ((match = /^Se eliminó el usuario (.+) \((.+)\)$/.exec(detail))) {
    return `Deleted user ${match[1]} (${match[2]})`;
  }
  if ((match = /^(\d+) registros procesados • Fuga detectada (\$.+ USD)$/.exec(detail))) {
    return `${match[1]} records processed • Leak detected ${match[2]}`;
  }
  if ((match = /^Análisis (.+?) actualizado a estado ([A-Z_]+)$/.exec(detail))) {
    return `Analysis ${match[1]} updated to ${STATUS_EN_MAP[match[2]] ?? match[2]}`;
  }
  if ((match = /^Configuración inicial: (\$.+ USD) • (\d+) servicios AWS seleccionados$/.exec(detail))) {
    return `Initial setup: ${match[1]} • ${match[2]} AWS services selected`;
  }
  if ((match = /^Tope ([^\s]+) en (\$.+ USD) \(alertas (\d+%\/\d+%)\)$/.exec(detail))) {
    return `${FREQ_EN_MAP[match[1]] ?? match[1]} cap at ${match[2]} (alerts ${match[3]})`;
  }
  if ((match = /^(.+) \((.+)\) por (\$.+ USD)$/.exec(detail))) {
    return `${match[1]} (${match[2]}) for ${match[3]}`;
  }
  if ((match = /^Se eliminó (.+) de Presupuesto Cloud$/.exec(detail))) {
    return `Removed ${match[1]} from Cloud Budget`;
  }

  return detail;
}

function convertUsdMentions(text: string, formatFromUsd: (amountUsd: number) => string): string {
  return text.replace(
    /(\+?)\$([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?|[0-9]+(?:\.[0-9]+)?)\s*USD/gi,
    (full, plusPrefix: string, num: string) => {
      const parsed = Number(num.replace(/,/g, ''));
      if (!Number.isFinite(parsed)) {
        return full;
      }
      return `${plusPrefix || ''}${formatFromUsd(parsed)}`;
    },
  );
}

export function localizeActivityItem(
  item: ProfileActivityItem,
  lang: AppLanguage,
  formatFromUsd: (amountUsd: number) => string,
): ProfileActivityItem {
  const translatedAction = translateAction(item.action, lang);
  const translatedDetail = convertUsdMentions(translateDetail(item.detail, lang), formatFromUsd);
  const translatedDevice = translateDevice(item.device, lang);

  return {
    ...item,
    action: translatedAction,
    detail: translatedDetail,
    device: translatedDevice,
  };
}
