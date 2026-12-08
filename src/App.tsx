/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { AppDataBackup, TaskRecord, TaskRule } from './types';
import {
  loadInitialData,
  saveDataToLocalStorage,
  getRuleScheduleMatchForDate,
  deleteRuleAndPendingRecords,
  skipFutureMonthlyLimitRecords,
  syncRuleToPendingRecords,
  getTodayString,
  deferRecordsToNextDay,
  isRuleSuspendedOnDate,
} from './services/dataStorage';
import { Navbar, ActiveTab } from './components/Navbar';
import { TaskRemindersView } from './components/TaskRemindersView';
import { AnalyticsView } from './components/AnalyticsView';
import { RuleManagerView } from './components/RuleManagerView';
import { TemplateOptimizationModal } from './components/TemplateOptimizationModal';
import { DataImportExportModal } from './components/DataImportExportModal';
import {
  CalendarCheck2,
  FolderOpen,
  Plus,
  RefreshCw,
} from 'lucide-react';

export default function App() {
  const [data, setData] = useState<AppDataBackup | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('tasks');
  const [tasksResetSignal, setTasksResetSignal] = useState(0);
  const [currentDate, setCurrentDate] = useState<string>(() => getTodayString());
  const [isImportExportOpen, setIsImportExportOpen] = useState(false);
  const [isOptimizationOpen, setIsOptimizationOpen] = useState(false);
  const [undoState, setUndoState] = useState<{ label: string; prevRecords: TaskRecord[]; prevRules?: TaskRule[] } | null>(null);

  const handleTabChange = useCallback((tab: ActiveTab) => {
    setActiveTab(tab);
    if (tab === 'tasks') {
      setTasksResetSignal((n) => n + 1);
    }
  }, []);

  // Load initial data on mount (defaults to empty unless user previously imported or saved)
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const loaded = await loadInitialData();
        if (mounted) {
          setData(loaded);
        }
      } catch (err) {
        console.error('Failed to load initial data:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Ensure records exist for the selected date if rules exist
  useEffect(() => {
    if (!data || !data.rules || data.rules.length === 0) return;

    const existingRecordRuleIds = new Set(
      data.records.filter((r) => r.date === currentDate).map((r) => r.ruleId)
    );

    const newRecords: TaskRecord[] = [];
    for (const r of data.rules) {
      if (isRuleSuspendedOnDate(r, currentDate) || existingRecordRuleIds.has(r.id)) continue;
      const match = getRuleScheduleMatchForDate(r, currentDate, data.records);
      if (match.matched) {
        newRecords.push({
          id: `${r.id}_${currentDate}`,
          ruleId: r.id,
          name: r.name,
          platform: r.platform,
          category: r.category,
          date: currentDate,
          time: r.time || '09:00',
          deadline: r.deadline || '23:59',
          timeSensitive: !!r.timeSensitive,
          targetDate: match.targetDate,
          daysUntilTarget: match.daysUntilTarget,
          expected: r.amount || 0,
          currency: r.currency,
          status: 'pending',
          actual: 0,
          received: false,
          path: r.path,
          notes: r.notes,
          priority: r.priority,
          createdAt: new Date().toISOString(),
        });
      }
    }

    if (newRecords.length > 0) {
      setData((prev) => {
        if (!prev) return prev;
        const updated: AppDataBackup = {
          ...prev,
          records: [...prev.records, ...newRecords],
        };
        saveDataToLocalStorage(updated);
        return updated;
      });
    }
  }, [currentDate, data?.rules]);

  // Update a single record (supports auto-skipping/restoring limits, next-activity-day deferral, and optional rule suspension on cancel)
  const handleUpdateRecord = useCallback(
    (
      updated: TaskRecord,
      skipRestOfPeriod?: boolean,
      suspendRuleOptions?: { suspendedUntil?: string; suspendReason?: string }
    ) => {
      setData((prev) => {
        if (!prev) return prev;

        const index = prev.records.findIndex((r) => r.id === updated.id);
        const prevRec = index >= 0 ? prev.records[index] : undefined;
        const prevStatus = prevRec?.status;

        // Special flow: "明日再试" -> mark today as 'deferred' and force create tomorrow's reminder for fuzzy-date monitoring
        if (updated.status === 'deferred') {
          const { updatedData, createdCount, noNextDateCount, lastNextDate } = deferRecordsToNextDay(prev, [updated]);
          const nextShort = lastNextDate ? lastNextDate.slice(5) : '明日';
          const deferLabel =
            noNextDateCount > 0
              ? `已标为今日不可执行「${updated.name}」（已至结束日期，未创建明日提醒）`
              : createdCount > 0
                ? `已标为明日(${nextShort})再试「${updated.name}」（已创建明日盯盘提醒）`
                : `已标为明日(${nextShort})再试「${updated.name}」（明日已有提醒，未重复创建）`;
          setUndoState({ label: deferLabel, prevRecords: prev.records });
          return updatedData;
        }

        let actionLabel = `已更新「${updated.name}」`;
        if (updated.status === 'pending') actionLabel = `已恢复待提醒「${updated.name}」`;
        else if (updated.status === 'done') actionLabel = `已完成「${updated.name}」`;
        else if (updated.status === 'skipped') actionLabel = `已跳过今日「${updated.name}」`;
        else if (updated.status === 'canceled') actionLabel = `已取消「${updated.name}」`;

        const cleanUpdated: TaskRecord =
          updated.status === 'pending' ? { ...updated, deferredToDate: undefined } : updated;

        let newRecords: TaskRecord[];
        if (index >= 0) {
          newRecords = [...prev.records];
          newRecords[index] = cleanUpdated;
        } else {
          newRecords = [...prev.records, cleanUpdated];
        }

        // If reverting a deferred record back to pending, clean up the untouched auto-created deferred clone
        if (cleanUpdated.status === 'pending' && prevStatus === 'deferred' && prevRec?.deferredToDate) {
          newRecords = newRecords.filter(
            (r) =>
              !(
                r.ruleId === cleanUpdated.ruleId &&
                r.date === prevRec.deferredToDate &&
                r.status === 'pending' &&
                r.deferredFromDate === cleanUpdated.date
              )
          );
        }

        let nextData: AppDataBackup = { ...prev, records: newRecords };

        const rule = prev.rules.find((r) => r.id === cleanUpdated.ruleId);
        const hasAnyCap =
          (!!rule?.monthlyLimit && rule.monthlyLimit > 0) ||
          (!!rule?.weeklyLimit && rule.weeklyLimit > 0) ||
          (!!rule?.solarTermLimit && rule.solarTermLimit > 0) ||
          (!!rule?.periodCapAmount && rule.periodCapAmount > 0) ||
          (!!rule?.remindAdvanceDays && rule.remindAdvanceDays > 0);

        // Run limit/cap evaluation both when completing AND when reverting a completed task
        const shouldEvaluatePeriod =
          skipRestOfPeriod || (hasAnyCap && (cleanUpdated.status === 'done' || prevStatus === 'done'));

        if (shouldEvaluatePeriod) {
          nextData = skipFutureMonthlyLimitRecords(
            nextData,
            cleanUpdated.ruleId,
            cleanUpdated.date,
            cleanUpdated.targetDate
          );
        }

        // Optional: when user cancels a task and chooses to also suspend its parent rule
        if (cleanUpdated.status === 'canceled' && suspendRuleOptions && rule) {
          const suspendedRule: TaskRule = {
            ...rule,
            active: false,
            suspendedUntil: suspendRuleOptions.suspendedUntil?.trim() || undefined,
            suspendReason: suspendRuleOptions.suspendReason?.trim() || undefined,
            updatedAt: new Date().toISOString(),
          };
          const { updatedData, removedPendingCount } = syncRuleToPendingRecords(nextData, suspendedRule);
          const untilTip = suspendedRule.suspendedUntil ? `至 ${suspendedRule.suspendedUntil.slice(5)} 自动恢复` : '后续不再自动提醒';
          const cleanedTip = removedPendingCount > 0 ? `，已清理 ${removedPendingCount} 条待办` : '';
          setUndoState({
            label: `已取消「${updated.name}」并挂起所属规则（${untilTip}${cleanedTip}）`,
            prevRecords: prev.records,
            prevRules: prev.rules,
          });
          return updatedData;
        }

        saveDataToLocalStorage(nextData);
        setUndoState({ label: actionLabel, prevRecords: prev.records });
        return nextData;
      });
    },
    []
  );

  // One-click skip rest of period
  const handleSkipMonthRemaining = useCallback((ruleId: string, fromDate: string) => {
    setData((prev) => {
      if (!prev) return prev;
      const nextData = skipFutureMonthlyLimitRecords(prev, ruleId, fromDate);
      if (nextData !== prev) {
        const ruleName = prev.rules.find((r) => r.id === ruleId)?.name || '任务';
        setUndoState({ label: `已将「${ruleName}」当期后续设为免提醒`, prevRecords: prev.records });
      }
      return nextData;
    });
  }, []);

  // Batch update records (applies period limit/cap/advance-reminder auto-skip, auto-restore, and batch deferral)
  const handleBatchUpdateRecords = useCallback((updatedList: TaskRecord[]) => {
    if (updatedList.length === 0) return;
    const firstStatus = updatedList[0].status;

    setData((prev) => {
      if (!prev) return prev;

      if (firstStatus === 'deferred') {
        const { updatedData, createdCount, alreadyExistedCount, noNextDateCount } = deferRecordsToNextDay(
          prev,
          updatedList
        );
        const parts: string[] = [];
        if (createdCount > 0) parts.push(`新建 ${createdCount} 条明日盯盘提醒`);
        if (alreadyExistedCount > 0) parts.push(`${alreadyExistedCount} 条明日已有未重复`);
        if (noNextDateCount > 0) parts.push(`${noNextDateCount} 条已至结束日期`);
        const label =
          parts.length > 0
            ? `已批量设为明日再试 ${updatedList.length} 项（${parts.join('，')}）`
            : `已批量设为明日再试 ${updatedList.length} 项`;
        setUndoState({ label, prevRecords: prev.records });
        return updatedData;
      }

      const actionLabel =
        firstStatus === 'done'
          ? `已批量完成 ${updatedList.length} 项任务`
          : firstStatus === 'pending'
            ? `已批量恢复 ${updatedList.length} 项为待提醒`
            : `已批量跳过 ${updatedList.length} 项任务`;

      setUndoState({ label: actionLabel, prevRecords: prev.records });

      const prevRecordMap = new Map<string, TaskRecord>();
      prev.records.forEach((r) => prevRecordMap.set(r.id, r));

      const map = new Map<string, TaskRecord>();
      const clonesToRemoveKeys = new Set<string>();

      updatedList.forEach((r) => {
        const prevRec = prevRecordMap.get(r.id);
        const cleaned = r.status === 'pending' ? { ...r, deferredToDate: undefined } : r;
        map.set(r.id, cleaned);
        if (cleaned.status === 'pending' && prevRec?.status === 'deferred' && prevRec.deferredToDate) {
          clonesToRemoveKeys.add(`${cleaned.ruleId}__${prevRec.deferredToDate}__${cleaned.date}`);
        }
      });

      let newRecords = prev.records.map((r) => (map.has(r.id) ? map.get(r.id)! : r));
      if (clonesToRemoveKeys.size > 0) {
        newRecords = newRecords.filter((r) => {
          if (r.status === 'pending' && r.deferredFromDate) {
            return !clonesToRemoveKeys.has(`${r.ruleId}__${r.date}__${r.deferredFromDate}`);
          }
          return true;
        });
      }

      let nextData: AppDataBackup = { ...prev, records: newRecords };

      for (const updated of updatedList) {
        const prevStatus = prevRecordMap.get(updated.id)?.status;
        if (updated.status !== 'done' && prevStatus !== 'done') continue;
        const rule = nextData.rules.find((r) => r.id === updated.ruleId);
        const hasAnyCap =
          (!!rule?.monthlyLimit && rule.monthlyLimit > 0) ||
          (!!rule?.weeklyLimit && rule.weeklyLimit > 0) ||
          (!!rule?.solarTermLimit && rule.solarTermLimit > 0) ||
          (!!rule?.periodCapAmount && rule.periodCapAmount > 0) ||
          (!!rule?.remindAdvanceDays && rule.remindAdvanceDays > 0);
        if (hasAnyCap) {
          nextData = skipFutureMonthlyLimitRecords(
            nextData,
            updated.ruleId,
            updated.date,
            updated.targetDate
          );
        }
      }

      saveDataToLocalStorage(nextData);
      return nextData;
    });
  }, []);

  // Undo last record status operation (and any paired rule suspension)
  const handleUndoLastAction = useCallback(() => {
    if (!undoState) return;
    const snapshotRecords = undoState.prevRecords;
    const snapshotRules = undoState.prevRules;
    setData((prev) => {
      if (!prev) return prev;
      const restored: AppDataBackup = {
        ...prev,
        records: snapshotRecords,
        ...(snapshotRules ? { rules: snapshotRules } : {}),
      };
      saveDataToLocalStorage(restored);
      return restored;
    });
    setUndoState(null);
  }, [undoState]);

  const handleDismissUndo = useCallback(() => {
    setUndoState(null);
  }, []);

  // Rules management handlers
  const handleAddRule = useCallback((newRule: TaskRule) => {
    setData((prev) => {
      if (!prev) return prev;
      const nextData: AppDataBackup = {
        ...prev,
        rules: [newRule, ...prev.rules],
      };
      saveDataToLocalStorage(nextData);
      return nextData;
    });
  }, []);

  // Update rule: automatically updates all unexecuted (pending) tasks of this rule!
  const handleUpdateRule = useCallback((updatedRule: TaskRule) => {
    setUndoState(null);
    setData((prev) => {
      if (!prev) return prev;
      const { updatedData } = syncRuleToPendingRecords(prev, updatedRule);
      return updatedData;
    });
  }, []);

  // Cascading rule deletion: automatically purges subsequent pending tasks
  const handleDeleteRuleWithCascade = useCallback((ruleId: string, fromDate?: string) => {
    setUndoState(null);
    setData((prev) => {
      if (!prev) return prev;
      const { updatedData } = deleteRuleAndPendingRecords(prev, ruleId, fromDate);
      return updatedData;
    });
  }, []);

  // Load new dataset
  const handleDataLoaded = useCallback((newData: AppDataBackup) => {
    setUndoState(null);
    setData(newData);
    setCurrentDate(getTodayString());
  }, []);

  // Pending count for navbar badge
  const pendingCountForToday = useMemo(() => {
    if (!data) return 0;
    return data.records.filter((r) => r.date === currentDate && r.status === 'pending').length;
  }, [data, currentDate]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-slate-600">
        <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mb-3" />
        <p className="text-sm font-semibold">正在载入应用...</p>
      </div>
    );
  }

  const hasData = !!data && (data.rules.length > 0 || data.records.length > 0);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
      {/* Top Navigation */}
      <Navbar
        activeTab={activeTab}
        onTabChange={handleTabChange}
        pendingCount={pendingCountForToday}
        totalRulesCount={data?.rules.length || 0}
        totalRecordsCount={data?.records.length || 0}
        onOpenImportExport={() => setIsImportExportOpen(true)}
        onOpenOptimization={() => setIsOptimizationOpen(true)}
        currentDate={currentDate}
      />

      {/* Main Content Area: dense padding on mobile + bottom clearance for mobile tab bar */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-2.5 sm:px-6 lg:px-8 py-2.5 sm:py-6 pb-20 sm:pb-6">
        {hasData || activeTab === 'rules' ? (
          <>
            {hasData && activeTab === 'tasks' && (
              <TaskRemindersView
                data={data!}
                currentDate={currentDate}
                resetSignal={tasksResetSignal}
                onDateChange={setCurrentDate}
                onUpdateRecord={handleUpdateRecord}
                onBatchUpdateRecords={handleBatchUpdateRecords}
                onSkipMonthRemaining={handleSkipMonthRemaining}
                undoBanner={undoState ? { label: undoState.label } : null}
                onUndoLastAction={handleUndoLastAction}
                onDismissUndo={handleDismissUndo}
                onNavigateToTab={(tab) => handleTabChange(tab as ActiveTab)}
              />
            )}

            {hasData && activeTab === 'analytics' && <AnalyticsView data={data!} />}

            {activeTab === 'rules' && (
              <RuleManagerView
                rules={data?.rules || []}
                records={data?.records || []}
                currentDate={currentDate}
                onAddRule={handleAddRule}
                onUpdateRule={handleUpdateRule}
                onDeleteRuleWithCascade={handleDeleteRuleWithCascade}
              />
            )}
          </>
        ) : (
          /* Empty Initial State: Clear prompt to import user's data or start fresh */
          <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-7 sm:p-12 text-center max-w-lg mx-auto my-6 sm:my-12 shadow-xs">
            <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-4">
              <FolderOpen className="w-8 h-8" />
            </div>
            <h2 className="text-lg font-bold text-slate-800">当前任务数据为空</h2>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed">
              系统当前未预置任何任务数据。您可以点击下方按钮导入您之前的 JSON 备份文件，或者直接创建第一条周期任务规则。
            </p>
            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setIsImportExportOpen(true)}
                className="w-full sm:w-auto px-5 py-3 sm:py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-2 transition-colors"
              >
                <FolderOpen className="w-4 h-4" />
                导入我的备份数据
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('rules')}
                className="w-full sm:w-auto px-5 py-3 sm:py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Plus className="w-4 h-4" />
                手动创建周期规则
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Footer (hidden on mobile because mobile uses bottom nav + top action pills) */}
      <footer className="hidden sm:block border-t border-slate-200/80 bg-white py-4 text-center text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>周期任务与收益提醒助手 · 纯现金收益大屏与周期任务管理</span>
          <div className="flex items-center gap-4">
            {hasData && (
              <button
                type="button"
                onClick={() => setIsOptimizationOpen(true)}
                className="hover:text-indigo-600 transition-colors"
              >
                模版优化诊断
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsImportExportOpen(true)}
              className="hover:text-indigo-600 transition-colors"
            >
              数据导入/导出
            </button>
          </div>
        </div>
      </footer>

      {/* Modals */}
      {data && (
        <>
          <TemplateOptimizationModal
            isOpen={isOptimizationOpen}
            onClose={() => setIsOptimizationOpen(false)}
            data={data}
          />

          <DataImportExportModal
            isOpen={isImportExportOpen}
            onClose={() => setIsImportExportOpen(false)}
            currentData={data}
            onDataLoaded={handleDataLoaded}
          />
        </>
      )}
    </div>
  );
}
