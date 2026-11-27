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
  const [currentDate, setCurrentDate] = useState<string>(() => getTodayString());
  const [isImportExportOpen, setIsImportExportOpen] = useState(false);
  const [isOptimizationOpen, setIsOptimizationOpen] = useState(false);
  const [undoState, setUndoState] = useState<{ label: string; prevRecords: TaskRecord[] } | null>(null);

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
      if (!r.active || existingRecordRuleIds.has(r.id)) continue;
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

  // Update a single record (supports auto-skipping or restoring remaining days in period)
  const handleUpdateRecord = useCallback((updated: TaskRecord, skipRestOfPeriod?: boolean) => {
    let actionLabel = `已更新「${updated.name}」`;
    if (updated.status === 'pending') actionLabel = `已恢复待提醒「${updated.name}」`;
    else if (updated.status === 'done') actionLabel = `已完成「${updated.name}」`;
    else if (updated.status === 'skipped') actionLabel = `已跳过今日「${updated.name}」`;
    else if (updated.status === 'canceled') actionLabel = `已取消「${updated.name}」`;

    setData((prev) => {
      if (!prev) return prev;
      setUndoState({ label: actionLabel, prevRecords: prev.records });

      const index = prev.records.findIndex((r) => r.id === updated.id);
      const prevStatus = index >= 0 ? prev.records[index].status : undefined;
      let newRecords: TaskRecord[];
      if (index >= 0) {
        newRecords = [...prev.records];
        newRecords[index] = updated;
      } else {
        newRecords = [...prev.records, updated];
      }
      let nextData: AppDataBackup = { ...prev, records: newRecords };

      const rule = prev.rules.find((r) => r.id === updated.ruleId);
      const hasAnyCap =
        (!!rule?.monthlyLimit && rule.monthlyLimit > 0) ||
        (!!rule?.weeklyLimit && rule.weeklyLimit > 0) ||
        (!!rule?.solarTermLimit && rule.solarTermLimit > 0) ||
        (!!rule?.periodCapAmount && rule.periodCapAmount > 0) ||
        (!!rule?.remindAdvanceDays && rule.remindAdvanceDays > 0);

      // Run limit/cap evaluation both when completing AND when reverting a completed task
      const shouldEvaluatePeriod =
        skipRestOfPeriod || (hasAnyCap && (updated.status === 'done' || prevStatus === 'done'));

      if (shouldEvaluatePeriod) {
        nextData = skipFutureMonthlyLimitRecords(
          nextData,
          updated.ruleId,
          updated.date,
          updated.targetDate
        );
      } else {
        saveDataToLocalStorage(nextData);
      }

      return nextData;
    });
  }, []);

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

  // Batch update records (applies period limit/cap/advance-reminder auto-skip & auto-restore on revert)
  const handleBatchUpdateRecords = useCallback((updatedList: TaskRecord[]) => {
    if (updatedList.length === 0) return;
    const firstStatus = updatedList[0].status;
    const actionLabel =
      firstStatus === 'done'
        ? `已批量完成 ${updatedList.length} 项任务`
        : firstStatus === 'pending'
          ? `已批量恢复 ${updatedList.length} 项为待提醒`
          : `已批量跳过 ${updatedList.length} 项任务`;

    setData((prev) => {
      if (!prev) return prev;
      setUndoState({ label: actionLabel, prevRecords: prev.records });

      const prevStatusMap = new Map<string, TaskRecord['status']>();
      prev.records.forEach((r) => prevStatusMap.set(r.id, r.status));

      const map = new Map<string, TaskRecord>();
      updatedList.forEach((r) => map.set(r.id, r));

      const newRecords = prev.records.map((r) => (map.has(r.id) ? map.get(r.id)! : r));
      let nextData: AppDataBackup = { ...prev, records: newRecords };

      for (const updated of updatedList) {
        const prevStatus = prevStatusMap.get(updated.id);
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

  // Undo last record status operation
  const handleUndoLastAction = useCallback(() => {
    if (!undoState) return;
    const snapshotRecords = undoState.prevRecords;
    setData((prev) => {
      if (!prev) return prev;
      const restored: AppDataBackup = {
        ...prev,
        records: snapshotRecords,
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
        onTabChange={setActiveTab}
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
                onDateChange={setCurrentDate}
                onUpdateRecord={handleUpdateRecord}
                onBatchUpdateRecords={handleBatchUpdateRecords}
                onSkipMonthRemaining={handleSkipMonthRemaining}
                undoBanner={undoState ? { label: undoState.label } : null}
                onUndoLastAction={handleUndoLastAction}
                onDismissUndo={handleDismissUndo}
                onNavigateToTab={(tab) => setActiveTab(tab as ActiveTab)}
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
