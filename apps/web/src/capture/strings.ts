import { useI18n } from "@/i18n";

// The capture box's words (fork-owned, docs/fork-customizations.md "One writing
// box and a slim sidebar"). Chinese for zh-CN, English otherwise. What a task's
// or an entry's fields are called comes from the planner's and the money
// tracker's own copy.

const en = {
  writeA: "What to add",
  note: "Note",
  task: "Task",
  spend: "Spend",
  taskPlaceholder: "Add a task…",
  addTask: "Add task",
  addSpend: "Add spend",
  calendar: "Calendar",
  notes: "Notes",
  notesPlaceholder: "Done when…",
  description: "Description",
  descriptionPlaceholder: "What for?",
  today: "Today",
  tomorrow: "Tomorrow",
  thisWeek: "This week",
  pickDate: "Pick a date…",
  skip: "Skip",
  next: "Next",
  done: "Done",
  close: "Close",
  open: "Open",
  retry: "Retry",
  taskAdded: "Added to Tasks",
  spendAdded: (amount: string) => `Logged ${amount} in Money`,
  incomeAdded: (amount: string) => `Logged ${amount} as income`,
  answersNotSaved: "It was added, but your last answers weren't saved.",
  markDone: (title: string) => `Mark “${title}” as done`,
  undo: "Undo",
  undoDone: (title: string) => `Undo: keep “${title}” open`,
};

export type CaptureStrings = typeof en;

const zhCN: CaptureStrings = {
  writeA: "要添加什么",
  note: "笔记",
  task: "任务",
  spend: "支出",
  taskPlaceholder: "添加任务…",
  addTask: "添加任务",
  addSpend: "添加支出",
  calendar: "日历",
  notes: "备注",
  notesPlaceholder: "完成的标准是…",
  description: "说明",
  descriptionPlaceholder: "花在什么上？",
  today: "今天",
  tomorrow: "明天",
  thisWeek: "本周",
  pickDate: "选择日期…",
  skip: "跳过",
  next: "下一步",
  done: "完成",
  close: "关闭",
  open: "打开",
  retry: "重试",
  taskAdded: "已添加到任务",
  spendAdded: (amount) => `已记入 ${amount}`,
  incomeAdded: (amount) => `已记入收入 ${amount}`,
  answersNotSaved: "已添加，但最后的回答没有保存。",
  markDone: (title) => `将“${title}”标记为完成`,
  undo: "撤销",
  undoDone: (title) => `撤销：保留“${title}”`,
};

export function captureStringsFor(locale: string): CaptureStrings {
  return locale === "zh-CN" ? zhCN : en;
}

export function useCaptureStrings(): CaptureStrings {
  return captureStringsFor(useI18n().locale);
}
