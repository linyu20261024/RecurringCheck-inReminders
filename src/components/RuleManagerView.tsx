import React, { useState, useMemo } from 'react';
import { TaskRule, FrequencyType, CurrencyType, PriorityType, TaskRecord } from '../types';
import {
  Plus,
  Search,
  CheckCircle2,
  Edit2,
  Trash2,
  Calendar,
  Layers,
  AlertTriangle,
  Clock,
  X,
  Repeat,
  Sparkles,
  Moon,
  Bell,
  Copy,
  PauseCircle,
  PlayCircle,
} from 'lucide-react';
import {
  ALL_SOLAR_TERMS,
  LUNAR_DAY_NAMES,
  LUNAR_MONTH_NAMES,
  getNextLunarMatchDate,
  formatLunarScheduleText,
} from '../services/lunarCalendar';
import {
  addDays,
  formatDate,
  formatGregorianYearlyText,
  getNextGregorianYearlyMatchDate,
  getTodayString,
  getRuleLifecycleStatus,
  RuleLifecycleStatus,
} from '../services/dataStorage';

interface RuleManagerViewProps {
  rules: TaskRule[];
  records: TaskRecord[];
  currentDate: string;
  onAddRule: (rule: TaskRule) => void;
  onUpdateRule: (rule: TaskRule) => void;
  onDeleteRuleWithCascade: (ruleId: string, fromDate?: string) => void;
}

export const RuleManagerView: React.FC<RuleManagerViewProps> = ({
  rules,
  records,
  currentDate,
  onAddRule,
  onUpdateRule,
  onDeleteRuleWithCascade,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [platformFilter, setPlatformFilter] = useState('all');
  const [frequencyFilter, setFrequencyFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | RuleLifecycleStatus>('all');

  const realTodayStr = useMemo(() => getTodayString(), []);

  // Modal state
  const [editingRule, setEditingRule] = useState<TaskRule | null>(null);
  const [copySourceRule, setCopySourceRule] = useState<TaskRule | null>(null);
  const [copyWeeklyEverydayConfirmed, setCopyWeeklyEverydayConfirmed] = useState<boolean>(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form fields
  const [formName, setFormName] = useState('');
  const [formPlatform, setFormPlatform] = useState('');
  const [formCategory, setFormCategory] = useState('签到');
  const [formFrequency, setFormFrequency] = useState<FrequencyType>('daily');
  const [formStartDate, setFormStartDate] = useState(currentDate);
  const [hasEndDate, setHasEndDate] = useState(false);
  const [formEndDate, setFormEndDate] = useState('');
  const [hasMonthlyLimit, setHasMonthlyLimit] = useState(false);
  const [formMonthlyLimit, setFormMonthlyLimit] = useState('1');
  const [hasWeeklyLimit, setHasWeeklyLimit] = useState(false);
  const [formWeeklyLimit, setFormWeeklyLimit] = useState('1');
  const [hasSolarTermLimit, setHasSolarTermLimit] = useState(false);
  const [formSolarTermLimit, setFormSolarTermLimit] = useState('1');

  const [formWeekdays, setFormWeekdays] = useState<number[]>([]);
  const [formMonthdays, setFormMonthdays] = useState<string>('1');
  const [formSolarMonths, setFormSolarMonths] = useState<number[]>([1]);
  const [formYearlyDays, setFormYearlyDays] = useState<number[]>([1]);
  const [formYearlyLastDayPolicy, setFormYearlyLastDayPolicy] = useState<'lastDay' | 'skip'>('lastDay');
  const [formLunarMode, setFormLunarMode] = useState<'yearly' | 'monthly'>('monthly');
  const [formLunarMonths, setFormLunarMonths] = useState<number[]>([]);
  const [formLunarMonthdays, setFormLunarMonthdays] = useState<number[]>([1, 15]); // default 初一、十五
  const [formLunarIncludeLeap, setFormLunarIncludeLeap] = useState<boolean>(false);
  const [formLunarLastDayPolicy, setFormLunarLastDayPolicy] = useState<'lastDay' | 'skip'>('lastDay');
  const [formRemindAdvanceDays, setFormRemindAdvanceDays] = useState<string>('0');
  const [formSolarTerms, setFormSolarTerms] = useState<string[]>([...ALL_SOLAR_TERMS]); // default all 24 solar terms

  const [formAmount, setFormAmount] = useState('0');
  const [formCurrency, setFormCurrency] = useState<CurrencyType>('CNY');
  const [formSingleCapAmount, setFormSingleCapAmount] = useState('');
  const [hasPeriodCap, setHasPeriodCap] = useState(false);
  const [formPeriodCapAmount, setFormPeriodCapAmount] = useState('');
  const [formPeriodCapScope, setFormPeriodCapScope] = useState<'week' | 'month' | 'solarTerm' | 'total'>('month');
  const [formMonthlyPolicy, setFormMonthlyPolicy] = useState<'lastDay' | 'skip'>('skip');
  const [formIntervalN, setFormIntervalN] = useState('2');
  const [formIntervalUnit, setFormIntervalUnit] = useState<'day' | 'week'>('day');
  const [formPriority, setFormPriority] = useState<PriorityType>('中');
  const [formTime, setFormTime] = useState('09:00');
  const [formDeadline, setFormDeadline] = useState('23:59');
  const [formTimeSensitive, setFormTimeSensitive] = useState(false);
  const [formPath, setFormPath] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Delete confirmation state
  const [deleteTargetRule, setDeleteTargetRule] = useState<TaskRule | null>(null);

  // Suspend (挂起) modal state
  const [suspendTargetRule, setSuspendTargetRule] = useState<TaskRule | null>(null);
  const [suspendMode, setSuspendMode] = useState<'indefinite' | 'until'>('indefinite');
  const [suspendUntilInput, setSuspendUntilInput] = useState<string>('');
  const [suspendReasonInput, setSuspendReasonInput] = useState<string>('');
  const [suspendError, setSuspendError] = useState<string | null>(null);

  // Platforms list
  const platformsList = useMemo(() => {
    return Array.from(new Set(rules.map((r) => r.platform))).sort();
  }, [rules]);

  // Categories list
  const categoriesList = useMemo(() => {
    return Array.from(new Set(rules.map((r) => r.category))).sort();
  }, [rules]);

  // Lifecycle status counts across all rules
  const statusCounts = useMemo(() => {
    const counts: Record<RuleLifecycleStatus, number> = {
      active: 0,
      expired: 0,
      upcoming: 0,
      paused: 0,
    };
    rules.forEach((r) => {
      counts[getRuleLifecycleStatus(r, realTodayStr)] += 1;
    });
    return counts;
  }, [rules, realTodayStr]);

  // Filtered rules (sorted: active & upcoming first, then paused, then expired)
  const filteredRules = useMemo(() => {
    const orderWeight: Record<RuleLifecycleStatus, number> = {
      active: 0,
      upcoming: 1,
      paused: 2,
      expired: 3,
    };
    return rules
      .filter((r) => {
        const status = getRuleLifecycleStatus(r, realTodayStr);
        if (statusFilter !== 'all' && status !== statusFilter) return false;
        if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
        if (platformFilter !== 'all' && r.platform !== platformFilter) return false;
        if (frequencyFilter !== 'all' && r.frequency !== frequencyFilter) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.trim().toLowerCase();
          const matchName = r.name.toLowerCase().includes(q);
          const matchPlat = r.platform.toLowerCase().includes(q);
          const matchPath = (r.path || '').toLowerCase().includes(q);
          const matchNotes = (r.notes || '').toLowerCase().includes(q);
          const matchCategory = (r.category || '').toLowerCase().includes(q);
          if (!matchName && !matchPlat && !matchPath && !matchNotes && !matchCategory) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const sa = orderWeight[getRuleLifecycleStatus(a, realTodayStr)];
        const sb = orderWeight[getRuleLifecycleStatus(b, realTodayStr)];
        return sa - sb;
      });
  }, [rules, statusFilter, categoryFilter, platformFilter, frequencyFilter, searchQuery, realTodayStr]);

  const handleOpenAddModal = () => {
    setEditingRule(null);
    setCopySourceRule(null);
    setCopyWeeklyEverydayConfirmed(false);
    setFormError(null);
    setFormName('');
    setFormPlatform('');
    setFormCategory('签到');
    setFormFrequency('daily');
    setFormStartDate(currentDate);
    setHasEndDate(false);
    setFormEndDate('');
    setHasMonthlyLimit(false);
    setFormMonthlyLimit('1');
    setHasWeeklyLimit(false);
    setFormWeeklyLimit('1');
    setHasSolarTermLimit(false);
    setFormSolarTermLimit('1');
    setFormWeekdays([]);
    setFormMonthdays('1');
    setFormMonthlyPolicy('skip');
    setFormIntervalN('2');
    setFormIntervalUnit('day');
    const [, curM, curD] = currentDate.split('-').map((n) => parseInt(n, 10));
    setFormSolarMonths([curM || 1]);
    setFormYearlyDays([curD || 1]);
    setFormYearlyLastDayPolicy('lastDay');
    setFormLunarMode('monthly');
    setFormLunarMonths([]);
    setFormLunarMonthdays([1, 15]);
    setFormLunarIncludeLeap(false);
    setFormLunarLastDayPolicy('lastDay');
    setFormRemindAdvanceDays('0');
    setFormSolarTerms([...ALL_SOLAR_TERMS]);
    setFormAmount('0');
    setFormCurrency('CNY');
    setFormSingleCapAmount('');
    setHasPeriodCap(false);
    setFormPeriodCapAmount('');
    setFormPeriodCapScope('month');
    setFormPriority('中');
    setFormTime('09:00');
    setFormDeadline('23:59');
    setFormTimeSensitive(false);
    setFormPath('');
    setFormNotes('');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (rule: TaskRule) => {
    setEditingRule(rule);
    setCopySourceRule(null);
    setCopyWeeklyEverydayConfirmed(false);
    setFormError(null);
    setFormName(rule.name);
    setFormPlatform(rule.platform);
    setFormCategory(rule.category);
    setFormFrequency(rule.frequency);
    setFormStartDate(rule.startDate || currentDate);
    setHasEndDate(!!rule.endDate);
    setFormEndDate(rule.endDate || '');
    setHasMonthlyLimit(!!rule.monthlyLimit && rule.monthlyLimit > 0);
    setFormMonthlyLimit(rule.monthlyLimit ? String(rule.monthlyLimit) : '1');
    setHasWeeklyLimit(!!rule.weeklyLimit && rule.weeklyLimit > 0);
    setFormWeeklyLimit(rule.weeklyLimit ? String(rule.weeklyLimit) : '1');
    setHasSolarTermLimit(!!rule.solarTermLimit && rule.solarTermLimit > 0);
    setFormSolarTermLimit(rule.solarTermLimit ? String(rule.solarTermLimit) : '1');
    setFormWeekdays(rule.weekdays || []);
    setFormMonthdays((rule.monthdays || []).join(', ') || '1');
    setFormMonthlyPolicy(rule.monthPolicy === 'lastDay' ? 'lastDay' : 'skip');
    setFormIntervalN(rule.intervalN ? String(rule.intervalN) : '2');
    setFormIntervalUnit(rule.unit === 'week' ? 'week' : 'day');
    setFormSolarMonths(
      rule.solarMonths && rule.solarMonths.length > 0
        ? [...rule.solarMonths]
        : rule.yearMonth
          ? [rule.yearMonth]
          : [1]
    );
    setFormYearlyDays(
      rule.monthdays && rule.monthdays.length > 0
        ? [...rule.monthdays]
        : rule.yearDay
          ? [rule.yearDay]
          : [1]
    );
    setFormYearlyLastDayPolicy(rule.monthPolicy === 'skip' ? 'skip' : 'lastDay');
    const isYearlyLunar = !!(rule.lunarMonths && rule.lunarMonths.length > 0);
    setFormLunarMode(isYearlyLunar ? 'yearly' : 'monthly');
    setFormLunarMonths(rule.lunarMonths ? [...rule.lunarMonths] : []);
    setFormLunarMonthdays(rule.lunarMonthdays && rule.lunarMonthdays.length > 0 ? [...rule.lunarMonthdays] : [1, 15]);
    setFormLunarIncludeLeap(!!rule.lunarIncludeLeapMonth);
    setFormLunarLastDayPolicy(rule.lunarLastDayPolicy === 'skip' ? 'skip' : 'lastDay');
    setFormRemindAdvanceDays(rule.remindAdvanceDays ? String(rule.remindAdvanceDays) : '0');
    setFormSolarTerms(rule.solarTerms && rule.solarTerms.length > 0 ? rule.solarTerms : [...ALL_SOLAR_TERMS]);
    setFormAmount(String(rule.amount ?? 0));
    setFormCurrency(rule.currency);
    setFormSingleCapAmount(rule.singleCapAmount && rule.singleCapAmount > 0 ? String(rule.singleCapAmount) : '');
    setHasPeriodCap(!!rule.periodCapAmount && rule.periodCapAmount > 0);
    setFormPeriodCapAmount(rule.periodCapAmount && rule.periodCapAmount > 0 ? String(rule.periodCapAmount) : '');
    setFormPeriodCapScope(rule.periodCapScope || 'month');
    setFormPriority(rule.priority);
    setFormTime(rule.time || '09:00');
    setFormDeadline(rule.deadline || '23:59');
    setFormTimeSensitive(!!rule.timeSensitive);
    setFormPath(rule.path || '');
    setFormNotes(rule.notes || '');
    setIsModalOpen(true);
  };

  // Copy-create from an existing rule: inherit all non-time fields, clear date/time fields so user must select
  const handleOpenCopyModal = (rule: TaskRule) => {
    setEditingRule(null);
    setCopySourceRule(rule);
    setCopyWeeklyEverydayConfirmed(false);
    setFormError(null);

    // Inherited fields
    setFormName(rule.name);
    setFormPlatform(rule.platform);
    setFormCategory(rule.category);
    setFormFrequency(rule.frequency);
    setHasMonthlyLimit(!!rule.monthlyLimit && rule.monthlyLimit > 0);
    setFormMonthlyLimit(rule.monthlyLimit ? String(rule.monthlyLimit) : '1');
    setHasWeeklyLimit(!!rule.weeklyLimit && rule.weeklyLimit > 0);
    setFormWeeklyLimit(rule.weeklyLimit ? String(rule.weeklyLimit) : '1');
    setHasSolarTermLimit(!!rule.solarTermLimit && rule.solarTermLimit > 0);
    setFormSolarTermLimit(rule.solarTermLimit ? String(rule.solarTermLimit) : '1');
    setFormMonthlyPolicy(rule.monthPolicy === 'lastDay' ? 'lastDay' : 'skip');
    setFormIntervalN(rule.intervalN ? String(rule.intervalN) : '2');
    setFormIntervalUnit(rule.unit === 'week' ? 'week' : 'day');
    setFormYearlyLastDayPolicy(rule.monthPolicy === 'skip' ? 'skip' : 'lastDay');
    const isYearlyLunar = !!(rule.lunarMonths && rule.lunarMonths.length > 0);
    setFormLunarMode(isYearlyLunar ? 'yearly' : 'monthly');
    setFormLunarIncludeLeap(!!rule.lunarIncludeLeapMonth);
    setFormLunarLastDayPolicy(rule.lunarLastDayPolicy === 'skip' ? 'skip' : 'lastDay');
    setFormRemindAdvanceDays(rule.remindAdvanceDays ? String(rule.remindAdvanceDays) : '0');
    setFormAmount(String(rule.amount ?? 0));
    setFormCurrency(rule.currency);
    setFormSingleCapAmount(rule.singleCapAmount && rule.singleCapAmount > 0 ? String(rule.singleCapAmount) : '');
    setHasPeriodCap(!!rule.periodCapAmount && rule.periodCapAmount > 0);
    setFormPeriodCapAmount(rule.periodCapAmount && rule.periodCapAmount > 0 ? String(rule.periodCapAmount) : '');
    setFormPeriodCapScope(rule.periodCapScope || 'month');
    setFormPriority(rule.priority);
    setFormTimeSensitive(!!rule.timeSensitive);
    setFormPath(rule.path || '');
    setFormNotes(rule.notes || '');

    // Time & Date fields cleared for explicit selection
    setFormStartDate('');
    setHasEndDate(!!rule.endDate);
    setFormEndDate('');
    setFormTime('');
    setFormDeadline('');
    setFormWeekdays([]);
    setFormMonthdays('');
    setFormSolarMonths([]);
    setFormYearlyDays([]);
    setFormLunarMonths([]);
    setFormLunarMonthdays([]);
    setFormSolarTerms([]);

    setIsModalOpen(true);
  };

  const handleSaveRule = () => {
    if (!formPlatform.trim()) {
      setFormError('请填写「所属平台 / 分类对象」');
      return;
    }
    if (!formName.trim()) {
      setFormError('请填写「任务名称」');
      return;
    }

    if (copySourceRule) {
      if (!formStartDate.trim()) {
        setFormError('复制创建需重新选定「开始生效日期」');
        return;
      }
      if (hasEndDate && !formEndDate.trim()) {
        setFormError('已勾选截止日期，请选定「结束截止日期」或勾选长期有效');
        return;
      }
      if (!formTime.trim()) {
        setFormError('复制创建需重新选定「执行时间点」（可直接点击快捷时间按钮）');
        return;
      }
      if (formFrequency === 'weekly' && formWeekdays.length === 0 && !copyWeeklyEverydayConfirmed) {
        setFormError('请选定每周提醒的星期几（或点击「每周每天均可触发」）');
        return;
      }
      if (formFrequency === 'yearly' && (formSolarMonths.length === 0 || formYearlyDays.length === 0)) {
        setFormError('请选定公历每年的月份与日期');
        return;
      }
      if (formFrequency === 'lunar') {
        if (formLunarMode === 'yearly' && formLunarMonths.length === 0) {
          setFormError('请选定农历年份对应的月份');
          return;
        }
        if (formLunarMonthdays.length === 0) {
          setFormError('请至少选定 1 个农历触发日期');
          return;
        }
      }
      if (formFrequency === 'solar' && formSolarTerms.length === 0) {
        setFormError('请至少选择 1 个适用的中国节气');
        return;
      }
    }

    const cleanStartDate = formStartDate || currentDate;
    const cleanEndDate = hasEndDate && formEndDate.trim() ? formEndDate.trim() : undefined;
    if (cleanEndDate && cleanEndDate < cleanStartDate) {
      setFormError('结束截止日期不能早于开始生效日期');
      return;
    }

    const amt = parseFloat(formAmount);
    const parsedSingleCap = parseFloat(formSingleCapAmount);
    const parsedPeriodCap = hasPeriodCap ? parseFloat(formPeriodCapAmount) : NaN;
    if (hasPeriodCap && (isNaN(parsedPeriodCap) || parsedPeriodCap <= 0)) {
      setFormError('已开启周期累计优惠封顶，请填写大于 0 的封顶金额');
      return;
    }

    const parsedMonthDays = formMonthdays
      .split(/[,， ]+/)
      .map((d) => parseInt(d.trim(), 10))
      .filter((n) => !isNaN(n) && n >= 1 && n <= 31);

    if (formFrequency === 'monthly' && parsedMonthDays.length === 0) {
      setFormError('请至少输入 1 个有效的公历每月日期（1–31）');
      return;
    }

    setFormError(null);

    const now = new Date().toISOString();
    const parsedMonthlyLimit = hasMonthlyLimit ? Math.max(1, parseInt(formMonthlyLimit, 10) || 1) : undefined;
    const parsedWeeklyLimit = hasWeeklyLimit ? Math.max(1, parseInt(formWeeklyLimit, 10) || 1) : undefined;
    const parsedSolarTermLimit = hasSolarTermLimit ? Math.max(1, parseInt(formSolarTermLimit, 10) || 1) : undefined;
    const parsedAdvanceDays =
      formFrequency === 'daily' ? 0 : Math.max(0, Math.min(90, parseInt(formRemindAdvanceDays, 10) || 0));
    const parsedIntervalN = Math.max(1, parseInt(formIntervalN, 10) || 1);
    const cleanTime = formTime.trim() || '09:00';
    const cleanDeadline = formDeadline.trim() || '23:59';

    const finalSolarMonths =
      formFrequency === 'yearly' ? (formSolarMonths.length > 0 ? formSolarMonths : [1]) : [];
    const finalMonthdays =
      formFrequency === 'yearly'
        ? formYearlyDays.length > 0
          ? formYearlyDays
          : [1]
        : formFrequency === 'monthly'
          ? parsedMonthDays
          : [];

    const finalLunarMonths =
      formFrequency === 'lunar' && formLunarMode === 'yearly'
        ? formLunarMonths.length > 0
          ? formLunarMonths
          : [1]
        : [];
    const finalLunarDays =
      formFrequency === 'lunar'
        ? formLunarMonthdays.length > 0
          ? formLunarMonthdays
          : [1]
        : [];

    const resolvedMonthPolicy =
      formFrequency === 'yearly'
        ? formYearlyLastDayPolicy
        : formFrequency === 'monthly'
          ? formMonthlyPolicy
          : editingRule?.monthPolicy || 'skip';

    const cleanSingleCap = !isNaN(parsedSingleCap) && parsedSingleCap > 0 ? parsedSingleCap : undefined;
    const cleanPeriodCap = hasPeriodCap && !isNaN(parsedPeriodCap) && parsedPeriodCap > 0 ? parsedPeriodCap : undefined;

    if (editingRule) {
      const updated: TaskRule = {
        ...editingRule,
        name: formName.trim(),
        platform: formPlatform.trim(),
        category: formCategory,
        frequency: formFrequency,
        startDate: formStartDate || editingRule.startDate || currentDate,
        endDate: cleanEndDate,
        time: cleanTime,
        deadline: cleanDeadline,
        timeSensitive: formTimeSensitive,
        monthlyLimit: parsedMonthlyLimit,
        weeklyLimit: parsedWeeklyLimit,
        solarTermLimit: parsedSolarTermLimit,
        remindAdvanceDays: parsedAdvanceDays > 0 ? parsedAdvanceDays : undefined,
        weekdays: formFrequency === 'weekly' ? formWeekdays : [],
        solarMonths: finalSolarMonths,
        monthdays: finalMonthdays,
        monthPolicy: resolvedMonthPolicy,
        intervalN: formFrequency === 'interval' ? parsedIntervalN : editingRule.intervalN,
        unit: formFrequency === 'interval' ? formIntervalUnit : editingRule.unit,
        lunarMonths: finalLunarMonths,
        lunarMonthdays: finalLunarDays,
        lunarIncludeLeapMonth: formFrequency === 'lunar' ? formLunarIncludeLeap : false,
        lunarLastDayPolicy: formFrequency === 'lunar' ? formLunarLastDayPolicy : 'lastDay',
        solarTerms: formFrequency === 'solar' ? formSolarTerms : [],
        amount: isNaN(amt) ? 0 : amt,
        currency: formCurrency,
        singleCapAmount: cleanSingleCap,
        periodCapAmount: cleanPeriodCap,
        periodCapScope: cleanPeriodCap ? formPeriodCapScope : undefined,
        priority: formPriority,
        path: formPath.trim(),
        notes: formNotes.trim(),
        updatedAt: now,
      };
      onUpdateRule(updated);
    } else {
      const newRule: TaskRule = {
        id: `rule_${Date.now()}`,
        name: formName.trim(),
        platform: formPlatform.trim(),
        category: formCategory,
        frequency: formFrequency,
        startDate: cleanStartDate,
        endDate: cleanEndDate,
        time: cleanTime,
        deadline: cleanDeadline,
        timeSensitive: formTimeSensitive,
        monthlyLimit: parsedMonthlyLimit,
        weeklyLimit: parsedWeeklyLimit,
        solarTermLimit: parsedSolarTermLimit,
        remindAdvanceDays: parsedAdvanceDays > 0 ? parsedAdvanceDays : undefined,
        weekdays: formFrequency === 'weekly' ? formWeekdays : [],
        solarMonths: finalSolarMonths,
        monthdays: finalMonthdays,
        monthPolicy: resolvedMonthPolicy,
        intervalN: formFrequency === 'interval' ? parsedIntervalN : undefined,
        unit: formFrequency === 'interval' ? formIntervalUnit : undefined,
        lunarMonths: finalLunarMonths,
        lunarMonthdays: finalLunarDays,
        lunarIncludeLeapMonth: formFrequency === 'lunar' ? formLunarIncludeLeap : false,
        lunarLastDayPolicy: formFrequency === 'lunar' ? formLunarLastDayPolicy : 'lastDay',
        solarTerms: formFrequency === 'solar' ? formSolarTerms : [],
        amount: isNaN(amt) ? 0 : amt,
        currency: formCurrency,
        singleCapAmount: cleanSingleCap,
        periodCapAmount: cleanPeriodCap,
        periodCapScope: cleanPeriodCap ? formPeriodCapScope : undefined,
        priority: formPriority,
        active: true,
        path: formPath.trim(),
        notes: formNotes.trim(),
        createdAt: now,
        updatedAt: now,
      };
      onAddRule(newRule);
    }

    setCopySourceRule(null);
    setIsModalOpen(false);
  };

  const handleOpenSuspendModal = (rule: TaskRule) => {
    setSuspendTargetRule(rule);
    setSuspendMode(rule.suspendedUntil && rule.suspendedUntil > realTodayStr ? 'until' : 'indefinite');
    setSuspendUntilInput(
      rule.suspendedUntil && rule.suspendedUntil > realTodayStr ? rule.suspendedUntil : addDays(realTodayStr, 7)
    );
    setSuspendReasonInput(rule.suspendReason || '');
    setSuspendError(null);
  };

  const handleResumeRule = (rule: TaskRule) => {
    onUpdateRule({
      ...rule,
      active: true,
      suspendedUntil: undefined,
      suspendReason: undefined,
      updatedAt: new Date().toISOString(),
    });
  };

  const confirmSuspendRule = () => {
    if (!suspendTargetRule) return;
    let finalUntil: string | undefined;
    if (suspendMode === 'until') {
      const cleanDate = suspendUntilInput.trim();
      if (!cleanDate) {
        setSuspendError('请选择自动恢复日期，或切换为「手动恢复前一直挂起」');
        return;
      }
      if (cleanDate <= realTodayStr) {
        setSuspendError(`自动恢复日期需晚于今日（${realTodayStr}）`);
        return;
      }
      finalUntil = cleanDate;
    }

    onUpdateRule({
      ...suspendTargetRule,
      active: false,
      suspendedUntil: finalUntil,
      suspendReason: suspendReasonInput.trim() || undefined,
      updatedAt: new Date().toISOString(),
    });
    setSuspendTargetRule(null);
  };

  const toggleRuleActive = (rule: TaskRule) => {
    const lifecycle = getRuleLifecycleStatus(rule, realTodayStr);
    if (lifecycle === 'expired') {
      handleOpenEditModal(rule);
      return;
    }
    if (lifecycle === 'paused') {
      handleResumeRule(rule);
      return;
    }
    handleOpenSuspendModal(rule);
  };

  const renderStatusBadge = (rule: TaskRule, compact = false) => {
    const lifecycle = getRuleLifecycleStatus(rule, realTodayStr);
    const sizeCls = compact ? 'text-[11px] px-2.5 py-1' : 'text-xs px-2 py-0.5';
    if (lifecycle === 'expired') {
      return (
        <button
          type="button"
          onClick={() => handleOpenEditModal(rule)}
          className={`${sizeCls} font-semibold rounded-lg transition-colors bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100`}
          title="规则有效期已截止，点击编辑延长日期或使用复制创建"
        >
          已过期
        </button>
      );
    }
    if (lifecycle === 'upcoming') {
      return (
        <button
          type="button"
          onClick={() => toggleRuleActive(rule)}
          className={`${sizeCls} font-semibold rounded-lg transition-colors bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100`}
          title={`未到开始日期 (${rule.startDate})，点击可挂起`}
        >
          待生效
        </button>
      );
    }
    if (lifecycle === 'paused') {
      return (
        <button
          type="button"
          onClick={() => toggleRuleActive(rule)}
          className={`${sizeCls} font-semibold rounded-lg transition-colors bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100`}
          title={
            rule.suspendedUntil
              ? `已挂起至 ${rule.suspendedUntil} 自动恢复，点击可立即恢复`
              : '已手动挂起，点击立即恢复启用'
          }
        >
          已挂起
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={() => toggleRuleActive(rule)}
        className={`${sizeCls} font-semibold rounded-lg transition-colors bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100`}
        title="规则生效中，点击可挂起"
      >
        生效中
      </button>
    );
  };

  const toggleWeekday = (day: number) => {
    setFormWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  };

  const weekdayLabels = ['日', '一', '二', '三', '四', '五', '六'];

  // Count pending records that will be auto-deleted if a rule is deleted
  const pendingRecordsToDeleteCount = useMemo(() => {
    if (!deleteTargetRule) return 0;
    return records.filter(
      (r) => r.ruleId === deleteTargetRule.id && r.status === 'pending' && r.date >= currentDate
    ).length;
  }, [deleteTargetRule, records, currentDate]);

  // Count pending records affected by suspending a rule
  const pendingRecordsToSuspendCount = useMemo(() => {
    if (!suspendTargetRule) return 0;
    return records.filter((r) => {
      if (r.ruleId !== suspendTargetRule.id || r.status !== 'pending') return false;
      if (suspendMode === 'until' && suspendUntilInput) {
        return r.date >= realTodayStr && r.date < suspendUntilInput;
      }
      return true;
    }).length;
  }, [suspendTargetRule, suspendMode, suspendUntilInput, records, realTodayStr]);

  const confirmDelete = () => {
    if (!deleteTargetRule) return;
    onDeleteRuleWithCascade(deleteTargetRule.id, currentDate);
    setDeleteTargetRule(null);
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Top Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-3.5 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-indigo-600 shrink-0" />
              <h2 className="text-sm sm:text-base font-bold text-slate-800">周期任务规则库</h2>
              <span className="text-xs text-slate-400">·</span>
              <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100">
                共 {rules.length} 条规则
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              支持设置起止范围及「月限1次」免提醒；删除规则将联动清理后续未完成待办
            </p>
          </div>

          <button
            type="button"
            onClick={handleOpenAddModal}
            className="w-full sm:w-auto px-4 py-2.5 sm:py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 shadow-2xs transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" />
            新增周期任务规则
          </button>
        </div>

        {/* Status Filter Pills (Reveals expired vs active vs paused accurately) */}
        <div className="pt-3 mt-3 border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(
            [
              { key: 'all', label: `全部 (${rules.length})`, activeCls: 'bg-slate-900 text-white' },
              { key: 'active', label: `生效中 (${statusCounts.active})`, activeCls: 'bg-emerald-600 text-white' },
              { key: 'expired', label: `已过期 (${statusCounts.expired})`, activeCls: 'bg-rose-600 text-white' },
              { key: 'upcoming', label: `待生效 (${statusCounts.upcoming})`, activeCls: 'bg-sky-600 text-white' },
              { key: 'paused', label: `已挂起 (${statusCounts.paused})`, activeCls: 'bg-amber-600 text-white' },
            ] as const
          ).map((item) => {
            if (item.key !== 'all' && item.key !== 'active' && item.key !== 'expired' && statusCounts[item.key] === 0) {
              return null;
            }
            const selected = statusFilter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setStatusFilter(item.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors shrink-0 ${
                  selected
                    ? `${item.activeCls} shadow-2xs`
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Filter Controls (Thumb-friendly on mobile) */}
        <div className="pt-2.5 grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <div className="relative col-span-2 sm:flex-1 sm:min-w-[180px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索规则/App/路径/备注..."
              className="w-full pl-8 pr-8 py-2 sm:py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-hidden focus:bg-white focus:ring-1 focus:ring-indigo-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 p-0.5"
                aria-label="清空搜索"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category */}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 text-xs text-slate-700 py-2 sm:py-1.5 px-2.5 rounded-xl focus:outline-hidden"
          >
            <option value="all">全部分类</option>
            {categoriesList.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          {/* Platform */}
          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 text-xs text-slate-700 py-2 sm:py-1.5 px-2.5 rounded-xl focus:outline-hidden"
          >
            <option value="all">全部平台</option>
            {platformsList.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          {/* Frequency */}
          <select
            value={frequencyFilter}
            onChange={(e) => setFrequencyFilter(e.target.value)}
            className="col-span-2 sm:col-span-1 bg-slate-50 border border-slate-200 text-xs text-slate-700 py-2 sm:py-1.5 px-2.5 rounded-xl focus:outline-hidden"
          >
            <option value="all">全部周期频次</option>
            <option value="daily">每日 (daily)</option>
            <option value="weekly">每周 (weekly)</option>
            <option value="monthly">公历每月 (monthly)</option>
            <option value="yearly">公历每年 (yearly)</option>
            <option value="lunar">农历每年/每月 (lunar)</option>
            <option value="solar">节气 (solar)</option>
            <option value="interval">每隔 N 天/周 (interval)</option>
            <option value="once">单次 (once)</option>
          </select>
        </div>
      </div>

      {/* Rules List: Responsive Mobile Cards (sm:hidden) + Desktop Table (hidden sm:block) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        {filteredRules.length === 0 ? (
          <div className="p-8 sm:p-12 text-center text-xs text-slate-400">
            {rules.length === 0
              ? '当前暂无规则，点击上方「新增周期任务规则」或在顶部「导入/导出数据」中载入备份。'
              : '未找到匹配的规则'}
          </div>
        ) : (
          <>
            {/* MOBILE CARD VIEW (Optimized for thumb tap and zero horizontal scroll) */}
            <div className="sm:hidden divide-y divide-slate-100">
              {filteredRules.map((r) => {
                const lifecycle = getRuleLifecycleStatus(r, realTodayStr);
                const isDimmed = lifecycle === 'expired' || lifecycle === 'paused';
                return (
                <div
                  key={r.id}
                  className={`p-3.5 space-y-2.5 transition-colors ${
                    isDimmed ? 'opacity-70 bg-slate-50/60' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-700">
                          {r.platform}
                        </span>
                        <h4 className="text-xs font-bold text-slate-900 truncate">{r.name}</h4>
                        {r.timeSensitive && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-rose-50 text-rose-600 border border-rose-200">
                            ⏰ 时间敏感
                          </span>
                        )}
                        {r.priority === '高' && (
                          <span className="text-[10px] font-bold px-1 py-0.2 rounded bg-rose-50 text-rose-600 border border-rose-200/50">
                            高
                          </span>
                        )}
                        {r.monthlyLimit && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-50 text-amber-700 border border-amber-200">
                            月限{r.monthlyLimit}次
                          </span>
                        )}
                        {r.weeklyLimit && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 border border-blue-200">
                            周限{r.weeklyLimit}次
                          </span>
                        )}
                        {r.solarTermLimit && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-purple-50 text-purple-700 border border-purple-200">
                            节气限{r.solarTermLimit}次
                          </span>
                        )}
                        {r.frequency === 'yearly' && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-0.5">
                            <Calendar className="w-2.5 h-2.5 text-rose-600" />
                            公历年度
                          </span>
                        )}
                        {r.frequency === 'lunar' && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-100/70 text-amber-800 border border-amber-300/60 flex items-center gap-0.5">
                            <Moon className="w-2.5 h-2.5 text-amber-600" />
                            {r.lunarMonths && r.lunarMonths.length > 0 ? '农历年度' : '农历'}
                          </span>
                        )}
                        {r.remindAdvanceDays && r.remindAdvanceDays > 0 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-sky-50 text-sky-700 border border-sky-200 flex items-center gap-0.5">
                            <Bell className="w-2.5 h-2.5 text-sky-600" />
                            提前{r.remindAdvanceDays}天
                          </span>
                        )}
                        {r.singleCapAmount && r.singleCapAmount > 0 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-teal-50 text-teal-700 border border-teal-200">
                            单次封顶{r.currency === 'CNY' ? `¥${r.singleCapAmount}` : r.singleCapAmount}
                          </span>
                        )}
                        {r.periodCapAmount && r.periodCapAmount > 0 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {r.periodCapScope === 'week'
                              ? '周'
                              : r.periodCapScope === 'solarTerm'
                                ? '节气'
                                : r.periodCapScope === 'total'
                                  ? '总'
                                  : '月'}
                            封顶{r.currency === 'CNY' ? `¥${r.periodCapAmount}` : r.periodCapAmount}
                          </span>
                        )}
                      </div>

                      {/* Schedule & Time info */}
                      <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-2 flex-wrap font-mono">
                        <span className="flex items-center gap-1 text-slate-700 font-medium">
                          <Clock className="w-3 h-3 text-slate-400" />
                          {r.time || '09:00'}{r.deadline && r.deadline !== '23:59' ? `~${r.deadline}` : ''}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span>
                          {r.frequency === 'daily' && '每日'}
                          {r.frequency === 'weekly' &&
                            (r.weekdays && r.weekdays.length > 0
                              ? `每周 ${r.weekdays.map((w) => `周${weekdayLabels[w]}`).join('、')}`
                              : '每周（每日触发）')}
                          {r.frequency === 'monthly' && `每月 ${(r.monthdays || []).join('、')}日`}
                          {r.frequency === 'yearly' &&
                            formatGregorianYearlyText(r.monthdays, r.solarMonths)}
                          {r.frequency === 'lunar' &&
                            formatLunarScheduleText(r.lunarMonthdays, r.lunarMonths)}
                          {r.frequency === 'solar' &&
                            `${(r.solarTerms || []).length === 24 || !(r.solarTerms?.length) ? '24节气活动' : (r.solarTerms || []).join('、')}`}
                          {r.frequency === 'interval' &&
                            `每 ${r.intervalN || 1} ${r.unit === 'week' ? '周' : '天'}`}
                          {r.frequency === 'once' && '单次'}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span
                          className={`font-mono text-[10px] ${
                            lifecycle === 'expired' ? 'text-rose-600 font-semibold' : ''
                          }`}
                        >
                          {r.startDate} ~ {r.endDate || (r.frequency === 'once' ? '单次' : '长期')}
                          {lifecycle === 'expired' && ' (已过期)'}
                        </span>
                      </div>

                      {/* Suspend info */}
                      {lifecycle === 'paused' && (r.suspendedUntil || r.suspendReason) && (
                        <div className="mt-1 flex items-center gap-1.5 flex-wrap text-[10px] text-amber-800 bg-amber-50/90 border border-amber-200/80 rounded-lg px-2 py-0.5">
                          <PauseCircle className="w-3 h-3 text-amber-600 shrink-0" />
                          {r.suspendedUntil && <span>挂起至 {r.suspendedUntil} 自动恢复</span>}
                          {r.suspendedUntil && r.suspendReason && <span>·</span>}
                          {r.suspendReason && <span className="truncate max-w-[200px]">原因: {r.suspendReason}</span>}
                        </div>
                      )}

                      {/* Path */}
                      {r.path && (
                        <div className="text-[10px] text-slate-400 font-mono truncate mt-0.5">
                          {r.path}
                        </div>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-xs font-bold tabular-nums text-indigo-700">
                        {r.currency === 'CNY'
                          ? `¥${(r.amount || 0).toFixed(2)}`
                          : `${(r.amount || 0).toLocaleString()} 分`}
                      </div>
                      {((r.singleCapAmount && r.singleCapAmount > 0) || (r.periodCapAmount && r.periodCapAmount > 0)) && (
                        <div className="text-[10px] text-teal-700 font-medium tabular-nums">
                          封顶{r.periodCapAmount ? ` ${r.currency === 'CNY' ? `¥${r.periodCapAmount}` : r.periodCapAmount}` : ` ${r.currency === 'CNY' ? `¥${r.singleCapAmount}` : r.singleCapAmount}`}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions Row (Thumb-friendly) */}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100/80 gap-2">
                    {renderStatusBadge(r, true)}

                    <div className="flex items-center gap-1.5 flex-wrap justify-end">
                      {lifecycle !== 'expired' &&
                        (lifecycle === 'paused' ? (
                          <button
                            type="button"
                            onClick={() => handleResumeRule(r)}
                            className="px-2.5 py-1.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg text-xs font-semibold border border-emerald-200 flex items-center gap-1"
                          >
                            <PlayCircle className="w-3 h-3" />
                            恢复
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenSuspendModal(r)}
                            className="px-2.5 py-1.5 text-amber-700 bg-amber-50 hover:bg-amber-100 rounded-lg text-xs font-semibold border border-amber-200 flex items-center gap-1"
                          >
                            <PauseCircle className="w-3 h-3" />
                            挂起
                          </button>
                        ))}
                      <button
                        type="button"
                        onClick={() => handleOpenCopyModal(r)}
                        className="px-2.5 py-1.5 text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg text-xs font-semibold border border-indigo-200 flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        复制创建
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(r)}
                        className="px-2.5 py-1.5 text-slate-700 hover:text-indigo-600 bg-slate-50 rounded-lg text-xs font-medium border border-slate-200 flex items-center gap-1"
                      >
                        <Edit2 className="w-3 h-3" />
                        编辑
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTargetRule(r)}
                        className="px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-medium border border-rose-200 flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        删除
                      </button>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>

            {/* DESKTOP TABLE VIEW (hidden on mobile) */}
            <div className="hidden sm:block overflow-x-auto max-h-[600px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-semibold sticky top-0 border-b border-slate-200 z-10">
                  <tr>
                    <th className="py-3 px-4">状态</th>
                    <th className="py-3 px-4">平台</th>
                    <th className="py-3 px-4">任务规则名称</th>
                    <th className="py-3 px-4">周期类型</th>
                    <th className="py-3 px-4">起止有效范围</th>
                    <th className="py-3 px-4">预期收益</th>
                    <th className="py-3 px-4">App 路径指引</th>
                    <th className="py-3 px-4 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRules.map((r) => {
                    const lifecycle = getRuleLifecycleStatus(r, realTodayStr);
                    const isDimmed = lifecycle === 'expired' || lifecycle === 'paused';
                    return (
                    <tr
                      key={r.id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        isDimmed ? 'opacity-70 bg-slate-50/50' : ''
                      }`}
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        {renderStatusBadge(r, false)}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-800">{r.platform}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800 flex items-center gap-1.5 flex-wrap">
                          <span>{r.name}</span>
                          {r.timeSensitive && (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-rose-50 text-rose-700 border border-rose-200">
                              ⏰ 时间敏感
                            </span>
                          )}
                          {r.monthlyLimit && (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-50 text-amber-700 border border-amber-200">
                              月限{r.monthlyLimit}次
                            </span>
                          )}
                          {r.weeklyLimit && (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 border border-blue-200">
                              周限{r.weeklyLimit}次
                            </span>
                          )}
                          {r.solarTermLimit && (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-purple-50 text-purple-700 border border-purple-200">
                              节气限{r.solarTermLimit}次
                            </span>
                          )}
                          {r.frequency === 'yearly' && (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-0.5">
                              <Calendar className="w-2.5 h-2.5 text-rose-600" />
                              公历年度
                            </span>
                          )}
                          {r.frequency === 'lunar' && (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-100/70 text-amber-800 border border-amber-300/60 flex items-center gap-0.5">
                              <Moon className="w-2.5 h-2.5 text-amber-600" />
                              {r.lunarMonths && r.lunarMonths.length > 0 ? '农历年度' : '农历'}
                            </span>
                          )}
                          {r.remindAdvanceDays && r.remindAdvanceDays > 0 && (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-sky-50 text-sky-700 border border-sky-200 flex items-center gap-0.5">
                              <Bell className="w-2.5 h-2.5 text-sky-600" />
                              提前{r.remindAdvanceDays}天
                            </span>
                          )}
                          {r.singleCapAmount && r.singleCapAmount > 0 && (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-teal-50 text-teal-700 border border-teal-200">
                              单次封顶{r.currency === 'CNY' ? `¥${r.singleCapAmount}` : r.singleCapAmount}
                            </span>
                          )}
                          {r.periodCapAmount && r.periodCapAmount > 0 && (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                              {r.periodCapScope === 'week'
                                ? '周'
                                : r.periodCapScope === 'solarTerm'
                                  ? '节气'
                                  : r.periodCapScope === 'total'
                                    ? '总'
                                    : '月'}
                              封顶{r.currency === 'CNY' ? `¥${r.periodCapAmount}` : r.periodCapAmount}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-400 flex-wrap">
                          <span>{r.category}</span>
                          {r.priority === '高' && (
                            <span className="text-rose-600 font-semibold">· 高优先级</span>
                          )}
                          {lifecycle === 'paused' && r.suspendedUntil && (
                            <span className="text-amber-700 font-semibold">· 挂起至 {r.suspendedUntil.slice(5)} 自动恢复</span>
                          )}
                          {lifecycle === 'paused' && r.suspendReason && (
                            <span className="text-amber-700">· {r.suspendReason}</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">
                        <div className="flex items-center gap-1 text-slate-800 font-semibold">
                          <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{r.time || '09:00'}{r.deadline && r.deadline !== '23:59' ? `~${r.deadline}` : ''}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {r.frequency === 'daily' && '每日'}
                          {r.frequency === 'weekly' &&
                            (r.weekdays && r.weekdays.length > 0
                              ? `每周 ${r.weekdays.map((w) => `周${weekdayLabels[w]}`).join('、')}`
                              : '每周（每日触发）')}
                          {r.frequency === 'monthly' && `每月 ${(r.monthdays || []).join('、')}日`}
                          {r.frequency === 'yearly' &&
                            formatGregorianYearlyText(r.monthdays, r.solarMonths)}
                          {r.frequency === 'lunar' &&
                            formatLunarScheduleText(r.lunarMonthdays, r.lunarMonths)}
                          {r.frequency === 'solar' &&
                            `${(r.solarTerms || []).length === 24 || !(r.solarTerms?.length) ? '24节气活动' : (r.solarTerms || []).join('、')}`}
                          {r.frequency === 'interval' &&
                            `每 ${r.intervalN || 1} ${r.unit === 'week' ? '周' : '天'}`}
                          {r.frequency === 'once' && '单次'}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        <span className={lifecycle === 'upcoming' ? 'text-sky-700 font-semibold' : ''}>
                          {r.startDate || '不限'}
                        </span>
                        <span className="text-slate-400 mx-1">至</span>
                        {lifecycle === 'expired' ? (
                          <span className="text-rose-600 font-semibold">
                            {r.endDate || r.startDate} (已过期)
                          </span>
                        ) : (
                          <span className={r.endDate ? 'text-slate-700' : 'text-emerald-600 font-semibold'}>
                            {r.endDate || (r.frequency === 'once' ? '单次生效' : '长期有效')}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-bold tabular-nums text-indigo-700">
                        <div>
                          {r.currency === 'CNY'
                            ? `¥${(r.amount || 0).toFixed(2)}`
                            : `${(r.amount || 0).toLocaleString()} 积分`}
                        </div>
                        {((r.singleCapAmount && r.singleCapAmount > 0) || (r.periodCapAmount && r.periodCapAmount > 0)) && (
                          <div className="text-[10px] font-medium text-teal-700 mt-0.5">
                            {r.singleCapAmount ? `单笔≤${r.currency === 'CNY' ? `¥${r.singleCapAmount}` : r.singleCapAmount}` : ''}
                            {r.singleCapAmount && r.periodCapAmount ? ' · ' : ''}
                            {r.periodCapAmount
                              ? `${r.periodCapScope === 'week' ? '周' : r.periodCapScope === 'solarTerm' ? '节气' : r.periodCapScope === 'total' ? '总' : '月'}封顶${r.currency === 'CNY' ? `¥${r.periodCapAmount}` : r.periodCapAmount}`
                              : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-500 max-w-xs truncate text-[11px]">
                        {r.path || '-'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          {lifecycle !== 'expired' &&
                            (lifecycle === 'paused' ? (
                              <button
                                type="button"
                                onClick={() => handleResumeRule(r)}
                                className="px-2 py-1 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors text-[11px] font-semibold flex items-center gap-1 border border-emerald-200/80"
                                title="立即解除挂起，恢复正常提醒"
                              >
                                <PlayCircle className="w-3.5 h-3.5" />
                                <span>恢复</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenSuspendModal(r)}
                                className="px-2 py-1 text-amber-700 hover:bg-amber-50 rounded-lg transition-colors text-[11px] font-semibold flex items-center gap-1"
                                title="暂时挂起此规则（保留历史数据，暂停后续提醒）"
                              >
                                <PauseCircle className="w-3.5 h-3.5" />
                                <span>挂起</span>
                              </button>
                            ))}
                          <button
                            type="button"
                            onClick={() => handleOpenCopyModal(r)}
                            className="px-2 py-1 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors text-[11px] font-semibold flex items-center gap-1"
                            title="复制创建规则（除日期时间外其余属性自动继承）"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>复制</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(r)}
                            className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition-colors"
                            title="编辑"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTargetRule(r)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                            title="删除规则并清理未完成待办"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Suspend Rule Configuration Modal */}
      {suspendTargetRule && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-200 animate-in slide-in-from-bottom sm:zoom-in-95">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-amber-50/60">
              <div className="flex items-center gap-2 text-amber-800">
                <PauseCircle className="w-5 h-5 shrink-0 text-amber-600" />
                <h3 className="text-sm font-bold">挂起规则（暂停提醒）</h3>
              </div>
              <button
                type="button"
                onClick={() => setSuspendTargetRule(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-5 space-y-3.5">
              <p className="text-xs text-slate-600 leading-relaxed">
                即将挂起规则 <strong className="text-slate-800 font-bold">「{suspendTargetRule.name}」</strong>
                （{suspendTargetRule.platform}）。挂起期间不会删除规则与历史收益，仅暂停生成待办提醒。
              </p>

              {/* Suspend Mode */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">挂起时长与恢复方式</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSuspendMode('indefinite');
                      setSuspendError(null);
                    }}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                      suspendMode === 'indefinite'
                        ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    手动恢复前一直挂起
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSuspendMode('until');
                      setSuspendError(null);
                    }}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                      suspendMode === 'until'
                        ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    定时挂起（自动恢复）
                  </button>
                </div>

                {suspendMode === 'until' && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] font-medium text-slate-600">自动恢复日期:</span>
                      <input
                        type="date"
                        value={suspendUntilInput}
                        min={addDays(realTodayStr, 1)}
                        onChange={(e) => {
                          setSuspendUntilInput(e.target.value);
                          setSuspendError(null);
                        }}
                        className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[
                        { label: '挂起3天', days: 3 },
                        { label: '挂起7天', days: 7 },
                        { label: '挂起30天', days: 30 },
                      ].map((preset) => (
                        <button
                          key={preset.days}
                          type="button"
                          onClick={() => {
                            setSuspendUntilInput(addDays(realTodayStr, preset.days));
                            setSuspendError(null);
                          }}
                          className="px-2 py-1 rounded-md bg-white border border-slate-200 text-[11px] font-medium text-slate-600 hover:border-amber-300 hover:text-amber-700"
                        >
                          {preset.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          const d = new Date(`${realTodayStr}T12:00:00`);
                          d.setMonth(d.getMonth() + 1, 1);
                          setSuspendUntilInput(formatDate(d));
                          setSuspendError(null);
                        }}
                        className="px-2 py-1 rounded-md bg-white border border-slate-200 text-[11px] font-medium text-slate-600 hover:border-amber-300 hover:text-amber-700"
                      >
                        至下月1日
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Reason */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">挂起原因（选填）</label>
                <input
                  type="text"
                  value={suspendReasonInput}
                  onChange={(e) => setSuspendReasonInput(e.target.value)}
                  placeholder="例：活动临时下线、系统维护、名额暂满..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                />
              </div>

              {suspendError && (
                <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                  {suspendError}
                </div>
              )}

              <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 text-[11px] text-amber-900 leading-relaxed">
                • 本次挂起将自动清理挂期内的 <strong>{pendingRecordsToSuspendCount} 条未完成待办</strong>，历史已完成收益完整保留；之后随时可在规则库点击「恢复」。
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSuspendTargetRule(null)}
                className="px-4 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-600"
              >
                取消
              </button>
              <button
                type="button"
                onClick={confirmSuspendRule}
                className="px-5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-xs"
              >
                确认挂起规则
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Rule Confirmation Dialog */}
      {deleteTargetRule && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-200 animate-in slide-in-from-bottom sm:zoom-in-95">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-rose-50/50">
              <div className="flex items-center gap-2 text-rose-700">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="text-sm font-bold">确认删除规则及后续待办？</h3>
              </div>
              <button
                onClick={() => setDeleteTargetRule(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-5 space-y-3">
              <p className="text-xs text-slate-600 leading-relaxed">
                即将删除规则 <strong className="text-slate-800 font-bold">「{deleteTargetRule.name}」</strong>
                （{deleteTargetRule.platform} · {deleteTargetRule.category}）。
              </p>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  自动清理机制说明:
                </div>
                <p className="text-[11px] leading-relaxed">
                  • 系统将<strong>自动删除</strong>该规则从今日（{currentDate}）起及未来的{' '}
                  <strong className="text-rose-700">{pendingRecordsToDeleteCount} 条未完成待办任务</strong>。
                </p>
                <p className="text-[11px] leading-relaxed">
                  • 历史已完成的实际收益记录将予以<strong>妥善保留</strong>，确保您的历史收益报表准确无误。
                </p>
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTargetRule(null)}
                className="px-4 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-600"
              >
                取消
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs"
              >
                确认删除并清理任务
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Rule Modal (Responsive Bottom Sheet on Mobile) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-xl w-full max-w-lg overflow-hidden border border-slate-200 max-h-[92vh] flex flex-col animate-in slide-in-from-bottom sm:zoom-in-95">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-800 truncate">
                  {copySourceRule
                    ? '复制创建周期任务规则'
                    : editingRule
                      ? '编辑周期任务规则'
                      : '新增周期任务规则'}
                </h3>
                {copySourceRule && (
                  <p className="text-[11px] text-indigo-700 truncate mt-0.5">
                    继承自「{copySourceRule.name}」· 除时间日期需选定外其余已继承
                  </p>
                )}
              </div>
              <button
                onClick={() => {
                  setCopySourceRule(null);
                  setIsModalOpen(false);
                }}
                className="text-slate-400 hover:text-slate-600 p-2 -mr-1 rounded-lg hover:bg-slate-200/60 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1">
              {copySourceRule && (
                <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-[11px] text-indigo-900 leading-relaxed flex items-start gap-2">
                  <Copy className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                  <div>
                    已继承原规则的平台、名称、收益、优惠封顶、周期限次、路径与备注；请重新选定下方的<strong>起止日期</strong>、<strong>提醒时间</strong>{copySourceRule.frequency !== 'daily' && copySourceRule.frequency !== 'interval' && copySourceRule.frequency !== 'once' ? '及周期触发日期' : ''}。
                  </div>
                </div>
              )}

              {/* Platform & Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    所属平台 / 分类对象
                  </label>
                  <input
                    type="text"
                    value={formPlatform}
                    onChange={(e) => setFormPlatform(e.target.value)}
                    placeholder="请输入平台、App 或人物名称"
                    className="w-full px-3 py-2 sm:py-1.5 border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">任务名称</label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="例如: 家人农历生日 / 周期打卡任务"
                    className="w-full px-3 py-2 sm:py-1.5 border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Start Date & End Date */}
              <div
                className={`p-3 rounded-xl space-y-2 border ${
                  copySourceRule && (!formStartDate || (hasEndDate && !formEndDate))
                    ? 'bg-amber-50/70 border-amber-300 ring-1 ring-amber-200'
                    : 'bg-indigo-50/50 border-indigo-100'
                }`}
              >
                <div className="flex items-center justify-between flex-wrap gap-1.5">
                  <label className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                    任务起止有效日期
                    {copySourceRule && !formStartDate && (
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500 text-white font-bold">
                        必选
                      </span>
                    )}
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!hasEndDate}
                      onChange={(e) => setHasEndDate(!e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>长期有效 (无截止日期)</span>
                  </label>
                </div>

                {copySourceRule && (
                  <div className="text-[11px] text-slate-500 flex items-center justify-between flex-wrap gap-1.5">
                    <span>
                      原起止：<span className="font-mono">{copySourceRule.startDate || '-'} ~ {copySourceRule.endDate || '长期'}</span>
                    </span>
                    <div className="flex items-center gap-1 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setFormStartDate(realTodayStr)}
                        className="px-2 py-0.5 rounded-md bg-white border border-indigo-200 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-50"
                      >
                        今日起
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormStartDate(addDays(realTodayStr, 1))}
                        className="px-2 py-0.5 rounded-md bg-white border border-indigo-200 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-50"
                      >
                        明日起
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const d = new Date(`${realTodayStr}T12:00:00`);
                          const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0);
                          if (!formStartDate) setFormStartDate(realTodayStr);
                          setHasEndDate(true);
                          setFormEndDate(formatDate(lastDay));
                        }}
                        className="px-2 py-0.5 rounded-md bg-white border border-indigo-200 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-50"
                      >
                        至本月底
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const d = new Date(`${realTodayStr}T12:00:00`);
                          const nextMonthEnd = new Date(d.getFullYear(), d.getMonth() + 2, 0);
                          if (!formStartDate) setFormStartDate(realTodayStr);
                          setHasEndDate(true);
                          setFormEndDate(formatDate(nextMonthEnd));
                        }}
                        className="px-2 py-0.5 rounded-md bg-white border border-indigo-200 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-50"
                      >
                        至下月底
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500 mb-1">
                      开始生效日期 {copySourceRule && !formStartDate ? '(请选定)' : ''}
                    </span>
                    <input
                      type="date"
                      value={formStartDate}
                      onChange={(e) => setFormStartDate(e.target.value)}
                      className={`w-full px-2.5 py-2 sm:py-1.5 border rounded-xl text-xs text-slate-800 focus:outline-hidden bg-white ${
                        copySourceRule && !formStartDate ? 'border-amber-400' : 'border-slate-300'
                      }`}
                    />
                  </div>

                  <div>
                    <span className="block text-[11px] font-medium text-slate-500 mb-1">
                      结束截止日期 {hasEndDate ? '(必填)' : '(已设长期)'}
                    </span>
                    <input
                      type="date"
                      disabled={!hasEndDate}
                      value={formEndDate}
                      onChange={(e) => setFormEndDate(e.target.value)}
                      placeholder={hasEndDate ? 'YYYY-MM-DD' : '长期有效'}
                      className={`w-full px-2.5 py-2 sm:py-1.5 border rounded-xl text-xs focus:outline-hidden ${
                        hasEndDate
                          ? copySourceRule && !formEndDate
                            ? 'border-amber-400 text-slate-800 bg-white'
                            : 'border-slate-300 text-slate-800 bg-white'
                          : 'border-slate-200 text-slate-400 bg-slate-100 cursor-not-allowed'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* Category, Frequency, Priority */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">分类</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-2.5 py-2 sm:py-1.5 border border-slate-300 rounded-xl text-xs text-slate-700 focus:outline-hidden bg-white"
                  >
                    <option value="签到">签到</option>
                    <option value="收益任务">收益任务</option>
                    <option value="限时活动">限时活动</option>
                    <option value="投资/理财">投资/理财</option>
                    <option value="纪念/生日">纪念/生日</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">优先级</label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value as PriorityType)}
                    className="w-full px-2.5 py-2 sm:py-1.5 border border-slate-300 rounded-xl text-xs text-slate-700 focus:outline-hidden bg-white"
                  >
                    <option value="高">高优先级</option>
                    <option value="中">中等</option>
                    <option value="低">低</option>
                  </select>
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">周期频次</label>
                  <select
                    value={formFrequency}
                    onChange={(e) => setFormFrequency(e.target.value as FrequencyType)}
                    className="w-full px-2.5 py-2 sm:py-1.5 border border-slate-300 rounded-xl text-xs text-slate-700 focus:outline-hidden bg-white"
                  >
                    <option value="daily">每日 (daily)</option>
                    <option value="weekly">每周 (weekly)</option>
                    <option value="monthly">公历每月 (monthly)</option>
                    <option value="yearly">公历每年 · 生日/纪念日 (yearly)</option>
                    <option value="lunar">农历每年/每月 (lunar)</option>
                    <option value="solar">中国二十四节气 (solar)</option>
                    <option value="interval">每隔 N 天/周 (interval)</option>
                    <option value="once">单次 (once)</option>
                  </select>
                </div>
              </div>

              {/* Scheduled Time & Time-Sensitivity Requirement */}
              <div
                className={`p-3 rounded-xl space-y-2.5 border ${
                  copySourceRule && !formTime
                    ? 'bg-amber-50/70 border-amber-300 ring-1 ring-amber-200'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between flex-wrap gap-1.5">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-indigo-600" />
                    预设提醒时间与时效要求
                    {copySourceRule && !formTime && (
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500 text-white font-bold">
                        必选
                      </span>
                    )}
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-rose-900 font-bold cursor-pointer bg-rose-50 px-2 py-1 rounded-lg border border-rose-200">
                    <input
                      type="checkbox"
                      checked={formTimeSensitive}
                      onChange={(e) => setFormTimeSensitive(e.target.checked)}
                      className="rounded border-rose-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                    />
                    <span>⏰ 时间敏感任务（置顶优先）</span>
                  </label>
                </div>

                {copySourceRule && (
                  <div className="text-[11px] text-slate-500 flex items-center justify-between flex-wrap gap-1.5">
                    <span>
                      原时间：<span className="font-mono">{copySourceRule.time || '09:00'} ~ {copySourceRule.deadline || '23:59'}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setFormTime(copySourceRule.time || '09:00');
                        setFormDeadline(copySourceRule.deadline || '23:59');
                      }}
                      className="px-2 py-0.5 rounded-md bg-white border border-indigo-200 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-50"
                    >
                      沿用原时间 ({copySourceRule.time || '09:00'})
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                  <div>
                    <span className="block text-[11px] font-medium text-slate-600 mb-1">
                      执行时间点 {copySourceRule && !formTime ? '(请选定)' : '(默认 09:00)'}
                    </span>
                    <input
                      type="time"
                      value={formTime}
                      onChange={(e) => setFormTime(e.target.value)}
                      className={`w-full px-2.5 py-2 sm:py-1.5 border rounded-xl text-xs font-mono text-slate-800 focus:outline-hidden bg-white mb-1.5 ${
                        copySourceRule && !formTime ? 'border-amber-400' : 'border-slate-300'
                      }`}
                    />
                    <div className="flex gap-1.5 flex-wrap">
                      {['08:00', '09:00', '10:00', '12:00', '15:00', '20:00'].map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setFormTime(t)}
                          className={`px-2 py-1 sm:px-1.5 sm:py-0.5 rounded text-[11px] sm:text-[10px] font-mono border transition-colors ${
                            formTime === t
                              ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="block text-[11px] font-medium text-slate-600 mb-1">
                      当日截止点 (默认 23:59)
                    </span>
                    <input
                      type="time"
                      value={formDeadline}
                      onChange={(e) => setFormDeadline(e.target.value)}
                      className="w-full px-2.5 py-2 sm:py-1.5 border border-slate-300 rounded-xl text-xs font-mono text-slate-800 focus:outline-hidden bg-white mb-1.5"
                    />
                    <div className="flex gap-1.5 flex-wrap">
                      {['12:00', '15:00', '19:00', '21:00', '23:59'].map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setFormDeadline(t)}
                          className={`px-2 py-1 sm:px-1.5 sm:py-0.5 rounded text-[11px] sm:text-[10px] font-mono border transition-colors ${
                            formDeadline === t
                              ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Advanced Period Limits Box: Week Limit, Month Limit, Solar Term Limit */}
              <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl space-y-2.5">
                <div className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  周期内完成次数上限控制（达标后自动免提醒）
                </div>

                {/* 1. Monthly Limit */}
                <div className="space-y-1">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasMonthlyLimit}
                      onChange={(e) => setHasMonthlyLimit(e.target.checked)}
                      className="rounded border-amber-300 text-amber-600 focus:ring-amber-500"
                    />
                    <span>限制自然月最多完成次数（如：每周五触发但当月只做 1 次）</span>
                  </label>
                  {hasMonthlyLimit && (
                    <div className="flex items-center gap-2 pl-5 pt-0.5">
                      <span className="text-[11px] text-amber-800">当月达成</span>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={formMonthlyLimit}
                        onChange={(e) => setFormMonthlyLimit(e.target.value)}
                        className="w-16 px-2 py-0.5 bg-white border border-amber-300 rounded-lg text-xs font-bold tabular-nums text-amber-900 focus:outline-hidden"
                      />
                      <span className="text-[11px] text-amber-800">次后，当月后续触发日自动免提醒</span>
                    </div>
                  )}
                </div>

                {/* 2. Weekly Limit */}
                <div className="space-y-1 border-t border-amber-200/50 pt-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasWeeklyLimit}
                      onChange={(e) => setHasWeeklyLimit(e.target.checked)}
                      className="rounded border-amber-300 text-amber-600 focus:ring-amber-500"
                    />
                    <span>限制自然周最多完成次数（如：周一到周五均可办，但每周仅限 1 次）</span>
                  </label>
                  {hasWeeklyLimit && (
                    <div className="flex items-center gap-2 pl-5 pt-0.5">
                      <span className="text-[11px] text-amber-800">自然周达成</span>
                      <input
                        type="number"
                        min="1"
                        max="7"
                        value={formWeeklyLimit}
                        onChange={(e) => setFormWeeklyLimit(e.target.value)}
                        className="w-16 px-2 py-0.5 bg-white border border-amber-300 rounded-lg text-xs font-bold tabular-nums text-amber-900 focus:outline-hidden"
                      />
                      <span className="text-[11px] text-amber-800">次后，本周后续触发日自动免提醒</span>
                    </div>
                  )}
                </div>

                {/* 3. Solar Term Limit */}
                <div className="space-y-1 border-t border-amber-200/50 pt-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasSolarTermLimit}
                      onChange={(e) => setHasSolarTermLimit(e.target.checked)}
                      className="rounded border-amber-300 text-amber-600 focus:ring-amber-500"
                    />
                    <span>限制每个24节气最多完成次数（如：每到立冬、小雪等节气期间仅做 1 次）</span>
                  </label>
                  {hasSolarTermLimit && (
                    <div className="flex items-center gap-2 pl-5 pt-0.5">
                      <span className="text-[11px] text-amber-800">每个节气达成</span>
                      <input
                        type="number"
                        min="1"
                        max="15"
                        value={formSolarTermLimit}
                        onChange={(e) => setFormSolarTermLimit(e.target.value)}
                        className="w-16 px-2 py-0.5 bg-white border border-amber-300 rounded-lg text-xs font-bold tabular-nums text-amber-900 focus:outline-hidden"
                      />
                      <span className="text-[11px] text-amber-800">次后，该节气期内后续触发日自动免提醒</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Weekly Day Selector */}
              {formFrequency === 'weekly' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between flex-wrap gap-1.5">
                    <label className="block text-xs font-semibold text-slate-600">
                      选择每周星期几提醒:
                    </label>
                    {copySourceRule && (
                      <div className="flex items-center gap-1.5">
                        {copySourceRule.weekdays && copySourceRule.weekdays.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setFormWeekdays([...(copySourceRule.weekdays || [])]);
                              setCopyWeeklyEverydayConfirmed(false);
                            }}
                            className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-[10px] font-semibold text-indigo-700"
                          >
                            沿用原星期 ({copySourceRule.weekdays.map((w) => `周${weekdayLabels[w]}`).join('、')})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setFormWeekdays([]);
                            setCopyWeeklyEverydayConfirmed(true);
                          }}
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                            copyWeeklyEverydayConfirmed && formWeekdays.length === 0
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white border-slate-200 text-slate-600'
                          }`}
                        >
                          每周每天均可触发
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          setCopyWeeklyEverydayConfirmed(false);
                          toggleWeekday(d);
                        }}
                        className={`py-2 sm:py-1 text-xs font-bold rounded-lg border transition-colors ${
                          formWeekdays.includes(d)
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        周{weekdayLabels[d]}
                      </button>
                    ))}
                  </div>
                  {formWeekdays.length === 0 && (
                    <p className="text-[11px] text-amber-700 mt-1">
                      提示：当前未勾选特定星期，将在周一至周日每天触发（常与上方「限制自然周最多完成次数」配合使用）。
                    </p>
                  )}
                </div>
              )}

              {/* Monthly Day Selector (Solar) */}
              {formFrequency === 'monthly' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between flex-wrap gap-1.5">
                    <label className="block text-xs font-semibold text-slate-600">
                      公历每月哪几天提醒 (逗号隔开，例: 1, 10, 15, 20)
                    </label>
                    {copySourceRule && copySourceRule.monthdays && copySourceRule.monthdays.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setFormMonthdays((copySourceRule.monthdays || []).join(', '))}
                        className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-[10px] font-semibold text-indigo-700"
                      >
                        沿用原日期 ({copySourceRule.monthdays.join('、')}日)
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={formMonthdays}
                    onChange={(e) => setFormMonthdays(e.target.value)}
                    placeholder="1, 10, 15"
                    className={`w-full px-3 py-2 sm:py-1.5 border rounded-xl text-xs text-slate-800 focus:outline-hidden ${
                      copySourceRule && !formMonthdays.trim() ? 'border-amber-400 bg-amber-50/30' : 'border-slate-300'
                    }`}
                  />
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formMonthlyPolicy === 'lastDay'}
                      onChange={(e) => setFormMonthlyPolicy(e.target.checked ? 'lastDay' : 'skip')}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>遇小月无 29/30/31 日时，自动顺延至当月最后一天提醒</span>
                  </label>
                </div>
              )}

              {/* Custom Interval Selector */}
              {formFrequency === 'interval' && (
                <div className="p-3 bg-indigo-50/50 border border-indigo-200 rounded-xl space-y-2">
                  <label className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                    <Repeat className="w-3.5 h-3.5 text-indigo-600" />
                    固定间隔周期设定（从上方「开始生效日期」起算）
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-700">每隔</span>
                    <input
                      type="number"
                      min="1"
                      max="365"
                      value={formIntervalN}
                      onChange={(e) => setFormIntervalN(e.target.value)}
                      className="w-20 px-2.5 py-1 bg-white border border-indigo-300 rounded-xl text-xs font-bold tabular-nums text-indigo-900 focus:outline-hidden text-center"
                    />
                    <select
                      value={formIntervalUnit}
                      onChange={(e) => setFormIntervalUnit(e.target.value as 'day' | 'week')}
                      className="px-2.5 py-1 bg-white border border-indigo-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-hidden"
                    >
                      <option value="day">天</option>
                      <option value="week">周</option>
                    </select>
                    <span className="text-xs text-slate-700">触发一次</span>
                  </div>
                </div>
              )}

              {/* Once Task Hint */}
              {formFrequency === 'once' && (
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-600">
                  📌 单次任务将在上方设定的「开始生效日期」（<strong>{formStartDate || currentDate}</strong>）当天触发提醒，支持配置提前提醒天数。
                </div>
              )}

              {/* Gregorian Yearly Month & Day Selector (Solar Birthday / Anniversary) */}
              {formFrequency === 'yearly' && (() => {
                const effectiveMonths = formSolarMonths.length > 0 ? formSolarMonths : copySourceRule ? [] : [1];
                const effectiveDays = formYearlyDays.length > 0 ? formYearlyDays : copySourceRule ? [] : [1];
                const previewBase = formStartDate && formStartDate > currentDate ? formStartDate : currentDate;
                const nextMatch =
                  effectiveMonths.length > 0 && effectiveDays.length > 0
                    ? getNextGregorianYearlyMatchDate(
                        previewBase,
                        effectiveDays,
                        effectiveMonths,
                        formYearlyLastDayPolicy
                      )
                    : null;
                const advNum = Math.max(0, Math.min(90, parseInt(formRemindAdvanceDays, 10) || 0));
                const remindStart = nextMatch && advNum > 0 ? addDays(nextMatch.solarDate, -advNum) : null;

                return (
                  <div className="p-3 bg-rose-50/60 border border-rose-200 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <label className="text-xs font-bold text-rose-950 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-rose-600" />
                        公历年度日期设定（生日 / 纪念日 / 年费）
                      </label>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {copySourceRule && copySourceRule.frequency === 'yearly' && (
                          <button
                            type="button"
                            onClick={() => {
                              setFormSolarMonths(
                                copySourceRule.solarMonths?.length
                                  ? [...copySourceRule.solarMonths]
                                  : copySourceRule.yearMonth
                                    ? [copySourceRule.yearMonth]
                                    : [1]
                              );
                              setFormYearlyDays(
                                copySourceRule.monthdays?.length
                                  ? [...copySourceRule.monthdays]
                                  : copySourceRule.yearDay
                                    ? [copySourceRule.yearDay]
                                    : [1]
                              );
                            }}
                            className="px-2 py-0.5 rounded-md bg-white border border-rose-200 text-[10px] font-semibold text-rose-700"
                          >
                            沿用原月日
                          </button>
                        )}
                        <span className="text-[10px] text-rose-700 font-medium">快速选月日:</span>
                        <input
                          type="date"
                          onChange={(e) => {
                            if (!e.target.value) return;
                            const parts = e.target.value.split('-');
                            const m = parseInt(parts[1], 10);
                            const d = parseInt(parts[2], 10);
                            if (m >= 1 && m <= 12) setFormSolarMonths([m]);
                            if (d >= 1 && d <= 31) setFormYearlyDays([d]);
                          }}
                          className="px-2 py-1 bg-white border border-rose-200 rounded-lg text-[11px] text-slate-700 focus:outline-hidden"
                        />
                      </div>
                    </div>

                    {/* 12 Months Grid */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-rose-900">
                          1. 选择公历月份（支持单选或多选）：
                        </span>
                        <span className="text-[10px] text-rose-700 font-medium">
                          {effectiveMonths.length > 0
                            ? `已选：${effectiveMonths.map((m) => `${m}月`).join('、')}`
                            : '未选'}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 sm:gap-1">
                        {Array.from({ length: 12 }, (_, idx) => idx + 1).map((monthNum) => {
                          const isSelected = effectiveMonths.includes(monthNum);
                          return (
                            <button
                              key={monthNum}
                              type="button"
                              onClick={() => {
                                setFormSolarMonths((prev) => {
                                  if (prev.includes(monthNum)) {
                                    return prev.length > 1 || copySourceRule
                                      ? prev.filter((x) => x !== monthNum)
                                      : prev;
                                  }
                                  return [...prev, monthNum].sort((a, b) => a - b);
                                });
                              }}
                              className={`py-1.5 sm:py-1 text-[11px] font-medium rounded-lg border transition-colors ${
                                isSelected
                                  ? 'bg-rose-600 text-white border-rose-600 font-bold shadow-2xs'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50'
                              }`}
                            >
                              {monthNum}月
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 31 Days Grid */}
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-semibold text-rose-900">
                        2. 选择公历日期（如生日 20日）：
                      </span>
                      <div className="grid grid-cols-6 sm:grid-cols-11 gap-1">
                        {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => {
                          const isSelected = effectiveDays.includes(d);
                          return (
                            <button
                              key={d}
                              type="button"
                              onClick={() => {
                                setFormYearlyDays((prev) => {
                                  if (prev.includes(d)) {
                                    return prev.length > 1 || copySourceRule
                                      ? prev.filter((x) => x !== d)
                                      : prev;
                                  }
                                  return [...prev, d].sort((a, b) => a - b);
                                });
                              }}
                              className={`py-1.5 sm:py-1 text-[11px] sm:text-[10px] font-medium rounded-lg border transition-colors ${
                                isSelected
                                  ? 'bg-rose-600 text-white border-rose-600 font-bold shadow-2xs'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50'
                              }`}
                            >
                              {d}日
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Feb 29 / Small Month Policy */}
                    <div className="pt-1 border-t border-rose-200/70">
                      <label className="flex items-center gap-1.5 text-[11px] text-rose-950 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formYearlyLastDayPolicy === 'lastDay'}
                          onChange={(e) => setFormYearlyLastDayPolicy(e.target.checked ? 'lastDay' : 'skip')}
                          className="rounded border-rose-300 text-rose-600 focus:ring-rose-500"
                        />
                        <span>遇非闰年2月29日或小月无31日时，自动顺延至当月最后一天（如2月28日）提醒</span>
                      </label>
                    </div>

                    {/* Live Next Occurrence Preview */}
                    {nextMatch && (
                      <div className="p-2.5 bg-white/90 border border-rose-200 rounded-xl text-[11px] text-rose-950 space-y-0.5">
                        <div className="flex items-center justify-between flex-wrap gap-1">
                          <span className="font-bold text-rose-800">
                            📅 下一次公历正日：{nextMatch.solarDate}（{formatGregorianYearlyText(effectiveDays, effectiveMonths)}）
                          </span>
                          <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-rose-100 text-rose-800">
                            {nextMatch.daysAway === 0 ? '就在基准日当天' : `距基准日还有 ${nextMatch.daysAway} 天`}
                          </span>
                        </div>
                        {remindStart && (
                          <div className="text-[10px] text-sky-700 font-medium">
                            🔔 已设提前 {advNum} 天提醒：将从 <strong>{remindStart}</strong> 起开始在待办清单显示倒计时
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Lunar Day & Month Selector (Supports Yearly Birthday/Anniversary & Monthly Recurring) */}
              {formFrequency === 'lunar' && (() => {
                const effectiveMonths =
                  formLunarMode === 'yearly'
                    ? formLunarMonths.length > 0
                      ? formLunarMonths
                      : copySourceRule
                        ? []
                        : [1]
                    : [];
                const effectiveDays =
                  formLunarMonthdays.length > 0 ? formLunarMonthdays : copySourceRule ? [] : [1];
                const previewBase = formStartDate && formStartDate > currentDate ? formStartDate : currentDate;
                const nextMatch =
                  effectiveDays.length > 0 && (formLunarMode === 'monthly' || effectiveMonths.length > 0)
                    ? getNextLunarMatchDate(
                        previewBase,
                        effectiveDays,
                        effectiveMonths,
                        formLunarIncludeLeap,
                        formLunarLastDayPolicy
                      )
                    : null;
                const advNum = Math.max(0, Math.min(90, parseInt(formRemindAdvanceDays, 10) || 0));
                const remindStart = nextMatch && advNum > 0 ? addDays(nextMatch.solarDate, -advNum) : null;

                return (
                  <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <label className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                        <Moon className="w-3.5 h-3.5 text-amber-600" />
                        农历日期设定 (中国传统阴历)
                      </label>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {copySourceRule && copySourceRule.frequency === 'lunar' && (
                          <button
                            type="button"
                            onClick={() => {
                              const isY = !!(copySourceRule.lunarMonths && copySourceRule.lunarMonths.length > 0);
                              setFormLunarMode(isY ? 'yearly' : 'monthly');
                              setFormLunarMonths(copySourceRule.lunarMonths ? [...copySourceRule.lunarMonths] : []);
                              setFormLunarMonthdays(
                                copySourceRule.lunarMonthdays?.length ? [...copySourceRule.lunarMonthdays] : [1]
                              );
                            }}
                            className="px-2 py-0.5 rounded-md bg-white border border-amber-300 text-[10px] font-semibold text-amber-800"
                          >
                            沿用原农历日期
                          </button>
                        )}
                        {/* Mode Toggle: Yearly Month+Day vs Monthly Day */}
                        <div className="flex items-center bg-white p-0.5 rounded-lg border border-amber-200">
                          <button
                            type="button"
                            onClick={() => {
                              setFormLunarMode('yearly');
                              if (!copySourceRule && formLunarMonths.length === 0) setFormLunarMonths([1]);
                              if (formLunarMonthdays.length > 1) setFormLunarMonthdays([formLunarMonthdays[0]]);
                            }}
                            className={`px-2 py-1 sm:py-0.5 rounded-md text-[11px] font-semibold transition-colors ${
                              formLunarMode === 'yearly'
                                ? 'bg-amber-600 text-white shadow-2xs'
                                : 'text-slate-600 hover:bg-amber-50'
                            }`}
                          >
                            每年某月某日
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFormLunarMode('monthly');
                              setFormLunarMonths([]);
                            }}
                            className={`px-2 py-1 sm:py-0.5 rounded-md text-[11px] font-semibold transition-colors ${
                              formLunarMode === 'monthly'
                                ? 'bg-amber-600 text-white shadow-2xs'
                                : 'text-slate-600 hover:bg-amber-50'
                            }`}
                          >
                            每月固定日
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Yearly Lunar Month Selector */}
                    {formLunarMode === 'yearly' && (
                      <div className="space-y-1.5 pt-0.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-amber-900">
                            1. 选择农历月份（支持单选或多选）：
                          </span>
                          <span className="text-[10px] text-amber-700 font-medium">
                            {effectiveMonths.length > 0
                              ? `已选：${effectiveMonths.map((m) => LUNAR_MONTH_NAMES[m - 1]).join('、')}`
                              : '未选'}
                          </span>
                        </div>
                        <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 sm:gap-1">
                          {LUNAR_MONTH_NAMES.map((label, idx) => {
                            const monthNum = idx + 1;
                            const isSelected = effectiveMonths.includes(monthNum);
                            return (
                              <button
                                key={monthNum}
                                type="button"
                                onClick={() => {
                                  setFormLunarMonths((prev) => {
                                    if (prev.includes(monthNum)) {
                                      return prev.length > 1 || copySourceRule
                                        ? prev.filter((x) => x !== monthNum)
                                        : prev;
                                    }
                                    return [...prev, monthNum].sort((a, b) => a - b);
                                  });
                                }}
                                className={`py-1.5 sm:py-1 text-[11px] font-medium rounded-lg border transition-colors ${
                                  isSelected
                                    ? 'bg-amber-600 text-white border-amber-600 font-bold shadow-2xs'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50'
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Lunar Day Grid */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-amber-900">
                          {formLunarMode === 'yearly' ? '2. 选择农历日期（如生日廿三）：' : '选择每月农历触发日：'}
                        </span>
                        {formLunarMode === 'monthly' && (
                          <div className="flex gap-1.5 text-[11px]">
                            <button
                              type="button"
                              onClick={() => setFormLunarMonthdays([1, 15])}
                              className="text-amber-700 hover:underline"
                            >
                              初一与十五
                            </button>
                            <span className="text-amber-300">·</span>
                            <button
                              type="button"
                              onClick={() => setFormLunarMonthdays([1])}
                              className="text-amber-700 hover:underline"
                            >
                              仅初一
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 sm:gap-1">
                        {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => {
                          const isSelected = formLunarMonthdays.includes(d);
                          const dayLabel = LUNAR_DAY_NAMES[d - 1] || `${d}日`;
                          return (
                            <button
                              key={d}
                              type="button"
                              onClick={() => {
                                setFormLunarMonthdays((prev) => {
                                  if (prev.includes(d)) {
                                    return prev.length > 1 || copySourceRule
                                      ? prev.filter((x) => x !== d)
                                      : prev;
                                  }
                                  return [...prev, d].sort((a, b) => a - b);
                                });
                              }}
                              className={`py-1.5 sm:py-1 text-[11px] sm:text-[10px] font-medium rounded-lg border transition-colors ${
                                isSelected
                                  ? 'bg-amber-600 text-white border-amber-600 font-bold shadow-2xs'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50'
                              }`}
                            >
                              {dayLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Leap Month & 29-day small month policy */}
                    <div className="pt-1 border-t border-amber-200/70 space-y-1.5">
                      <label className="flex items-center gap-1.5 text-[11px] text-amber-950 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formLunarLastDayPolicy === 'lastDay'}
                          onChange={(e) => setFormLunarLastDayPolicy(e.target.checked ? 'lastDay' : 'skip')}
                          className="rounded border-amber-300 text-amber-600 focus:ring-amber-500"
                        />
                        <span>遇到农历小月（29天）且选了「三十」时自动顺延至廿九（如腊月廿九除夕）</span>
                      </label>
                      <label className="flex items-center gap-1.5 text-[11px] text-amber-950 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formLunarIncludeLeap}
                          onChange={(e) => setFormLunarIncludeLeap(e.target.checked)}
                          className="rounded border-amber-300 text-amber-600 focus:ring-amber-500"
                        />
                        <span>遇到闰月时同样触发提醒（生日/周年纪念通常不勾选，仅正月初日提醒）</span>
                      </label>
                    </div>

                    {/* Live Next Occurrence Preview */}
                    {nextMatch && (
                      <div className="p-2.5 bg-white/90 border border-amber-200 rounded-xl text-[11px] text-amber-950 space-y-0.5">
                        <div className="flex items-center justify-between flex-wrap gap-1">
                          <span className="font-bold text-amber-800">
                            📅 下一次正日公历：{nextMatch.solarDate}（{nextMatch.lunarInfo.fullLunarString}）
                          </span>
                          <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-amber-100 text-amber-800">
                            {nextMatch.daysAway === 0 ? '就在基准日当天' : `距基准日还有 ${nextMatch.daysAway} 天`}
                          </span>
                        </div>
                        {remindStart && (
                          <div className="text-[10px] text-sky-700 font-medium">
                            🔔 已设提前 {advNum} 天提醒：将从 <strong>{remindStart}</strong> 起开始在待办清单显示倒计时
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 24 Solar Terms Selector */}
              {formFrequency === 'solar' && (
                <div className="p-3 bg-purple-50/60 border border-purple-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-1.5">
                    <label className="text-xs font-bold text-purple-900 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                      中国二十四节气范围选择
                    </label>
                    <div className="flex items-center gap-2 text-[11px] flex-wrap">
                      {copySourceRule &&
                        copySourceRule.frequency === 'solar' &&
                        copySourceRule.solarTerms &&
                        copySourceRule.solarTerms.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setFormSolarTerms([...(copySourceRule.solarTerms || [])])}
                            className="px-2 py-0.5 rounded-md bg-white border border-purple-300 text-[10px] font-semibold text-purple-700"
                          >
                            沿用原节气
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={() => setFormSolarTerms([...ALL_SOLAR_TERMS])}
                        className="text-purple-700 hover:underline"
                      >
                        全选24节气
                      </button>
                      <span className="text-purple-300">·</span>
                      <button
                        type="button"
                        onClick={() => setFormSolarTerms([])}
                        className="text-purple-700 hover:underline"
                      >
                        清空
                      </button>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500">勾选适用的中国传统二十四节气（通常在节气当日触发）：</p>
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 pt-1">
                    {ALL_SOLAR_TERMS.map((term) => {
                      const isSelected = formSolarTerms.includes(term);
                      return (
                        <button
                          key={term}
                          type="button"
                          onClick={() => {
                            setFormSolarTerms((prev) =>
                              prev.includes(term) ? prev.filter((t) => t !== term) : [...prev, term]
                            );
                          }}
                          className={`py-1.5 sm:py-1 text-xs rounded-lg border transition-colors font-medium ${
                            isSelected
                              ? 'bg-purple-600 text-white border-purple-600 font-bold shadow-2xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-purple-50'
                          }`}
                        >
                          {term}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Advance Reminder Days Box (Available for all non-daily frequencies) */}
              {formFrequency !== 'daily' && (
                <div className="p-3 bg-sky-50/70 border border-sky-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <label className="text-xs font-bold text-sky-950 flex items-center gap-1.5">
                      <Bell className="w-3.5 h-3.5 text-sky-600" />
                      提前提醒天数设定（支持生日/还款/续费提前预热）
                    </label>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-sky-800">提前</span>
                      <input
                        type="number"
                        min="0"
                        max="90"
                        value={formRemindAdvanceDays}
                        onChange={(e) => setFormRemindAdvanceDays(e.target.value)}
                        className="w-14 px-2 py-0.5 bg-white border border-sky-300 rounded-lg text-xs font-bold tabular-nums text-sky-900 focus:outline-hidden text-center"
                      />
                      <span className="text-[11px] text-sky-800">天提醒</span>
                    </div>
                  </div>

                  <div className="flex gap-1.5 flex-wrap">
                    {[
                      { label: '当天(0天)', value: '0' },
                      { label: '提前1天', value: '1' },
                      { label: '提前3天', value: '3' },
                      { label: '提前7天', value: '7' },
                      { label: '提前15天', value: '15' },
                      { label: '提前30天', value: '30' },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setFormRemindAdvanceDays(opt.value)}
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-medium border transition-colors ${
                          (formRemindAdvanceDays || '0') === opt.value
                            ? 'bg-sky-600 text-white border-sky-600 font-bold shadow-2xs'
                            : 'bg-white text-slate-600 border-sky-200 hover:bg-sky-100/60'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <p className="text-[11px] text-sky-800/80 leading-relaxed">
                    设置提前天数后，将在目标正日前 N 天起开始提醒并展示剩余天数倒计时；若您提前打卡完成，则本轮后续日期自动免提醒。
                  </p>
                </div>
              )}

              {/* Amount, Currency & Benefit Cap (优惠封顶设置) */}
              <div className="p-3 bg-teal-50/50 border border-teal-200/80 rounded-xl space-y-2.5">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">预期单次收益/优惠</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      value={formAmount}
                      onChange={(e) => setFormAmount(e.target.value)}
                      className="w-full px-3 py-2 sm:py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold tabular-nums text-slate-800 focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      单次优惠封顶 (选填)
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      value={formSingleCapAmount}
                      onChange={(e) => setFormSingleCapAmount(e.target.value)}
                      placeholder="留空表示不限"
                      className="w-full px-3 py-2 sm:py-1.5 bg-white border border-teal-300 rounded-xl text-xs font-bold tabular-nums text-teal-900 focus:outline-hidden"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">收益计量单位</label>
                    <select
                      value={formCurrency}
                      onChange={(e) => setFormCurrency(e.target.value as CurrencyType)}
                      className="w-full px-2.5 py-2 sm:py-1.5 border border-slate-300 rounded-xl text-xs text-slate-700 focus:outline-hidden bg-white"
                    >
                      <option value="CNY">CNY (元人民币)</option>
                      <option value="points">points (积分/积点)</option>
                      <option value="other">other (时长/礼券)</option>
                    </select>
                  </div>
                </div>

                <div className="border-t border-teal-200/60 pt-2 space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-teal-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasPeriodCap}
                      onChange={(e) => setHasPeriodCap(e.target.checked)}
                      className="rounded border-teal-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span>开启周期累计优惠封顶（用满封顶额度后，该周期自动免提醒）</span>
                  </label>
                  {hasPeriodCap && (
                    <div className="flex items-center gap-2 pl-5 flex-wrap">
                      <select
                        value={formPeriodCapScope}
                        onChange={(e) =>
                          setFormPeriodCapScope(e.target.value as 'week' | 'month' | 'solarTerm' | 'total')
                        }
                        className="px-2 py-1.5 sm:py-1 bg-white border border-teal-300 rounded-lg text-xs font-semibold text-teal-900 focus:outline-hidden"
                      >
                        <option value="month">每个自然月封顶</option>
                        <option value="week">每个自然周封顶</option>
                        <option value="solarTerm">每个节气封顶</option>
                        <option value="total">规则全期总封顶</option>
                      </select>
                      <span className="text-xs text-teal-800">最高累计</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        value={formPeriodCapAmount}
                        onChange={(e) => setFormPeriodCapAmount(e.target.value)}
                        placeholder="例: 50"
                        className="w-24 px-2.5 py-1.5 sm:py-1 bg-white border border-teal-300 rounded-lg text-xs font-bold tabular-nums text-teal-900 focus:outline-hidden"
                      />
                      <span className="text-xs text-teal-800 font-medium">
                        {formCurrency === 'CNY' ? '元' : formCurrency === 'points' ? '积分' : '单位'}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* App Internal Path */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  操作路径 / 备忘指引 (选填)
                </label>
                <input
                  type="text"
                  value={formPath}
                  onChange={(e) => setFormPath(e.target.value)}
                  placeholder="例如: 首页 -> 任务中心（选填）"
                  className="w-full px-3 py-2 sm:py-1.5 border border-slate-300 rounded-xl text-xs font-mono text-slate-800 focus:outline-hidden"
                />
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">备注说明</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="例如: 生日祝福/礼物准备、活动细则说明等（选填）"
                  className="w-full px-3 py-2 sm:py-1.5 border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-hidden resize-none"
                />
              </div>

              {/* Validation Error Banner */}
              {formError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
            </div>

            <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end gap-2.5 shrink-0 safe-bottom">
              <button
                type="button"
                onClick={() => {
                  setCopySourceRule(null);
                  setIsModalOpen(false);
                }}
                className="px-4 py-2.5 sm:py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 bg-white"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleSaveRule}
                className="flex-1 sm:flex-initial px-5 py-2.5 sm:py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 shadow-xs"
              >
                {copySourceRule ? '确认复制创建规则' : '保存规则'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
