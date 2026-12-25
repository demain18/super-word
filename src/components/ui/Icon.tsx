/**
 * 아이콘. lucide 선 아이콘 한 벌만 쓴다(크기 기본 16, 선 굵기 1.75, 색은 글자색).
 * 이모지와 텍스트 기호(✓ › ← 등)를 대신하되, 뜻을 더해 주는 자리에만 쓴다.
 */
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  FilePen,
  FileText,
  History,
  Info,
  LogOut,
  Menu,
  MousePointerClick,
  Pencil,
  Plane,
  Plus,
  Minus,
  Receipt,
  Save,
  Scale,
  Search,
  SendHorizontal,
  Sparkles,
  Ticket,
  Trash2,
  Globe,
  Lock,
  Undo2,
  TrendingUp,
  X,
  type LucideIcon,
  Maximize2,
} from 'lucide-react';

const ICONS = {
  building: Building2,
  plane: Plane,
  clipboard: ClipboardList,
  calendar: CalendarDays,
  trending: TrendingUp,
  receipt: Receipt,
  contract: FilePen,
  document: FileText,
  check: Check,
  search: Search,
  menu: Menu,
  save: Save,
  sparkle: Sparkles,
  scale: Scale,
  trash: Trash2,
  chevronDown: ChevronDown,
  chevronLeft: ChevronLeft,
  chevronRight: ChevronRight,
  arrowLeft: ArrowLeft,
  plus: Plus,
  minus: Minus,
  close: X,
  ticket: Ticket,
  info: Info,
  alert: AlertTriangle,
  success: CheckCircle2,
  send: SendHorizontal,
  download: Download,
  logout: LogOut,
  pencil: Pencil,
  pointer: MousePointerClick,
  history: History,
  undo: Undo2,
  globe: Globe,
  lock: Lock,
  expand: Maximize2,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

interface IconProps {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
  title?: string;
}

export default function Icon({ name, size = 16, strokeWidth = 1.75, className, title }: IconProps) {
  const C = ICONS[name];
  return (
    <C
      size={size}
      strokeWidth={strokeWidth}
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      style={{ flex: 'none', display: 'block' }}
    />
  );
}
