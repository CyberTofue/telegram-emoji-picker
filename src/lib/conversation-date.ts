const DAY_MS = 24 * 60 * 60 * 1000;

export function formatConversationDate(timestamp: number): string {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return "";

  const today = new Date();
  const dateDay = Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  );
  const todayDay = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );
  const dayDifference = Math.floor((todayDay - dateDay) / DAY_MS);

  if (dayDifference <= 0) return "Today";
  if (dayDifference === 1) return "Yesterday";
  if (dayDifference < 7) {
    return new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(date);
  }

  const options: Intl.DateTimeFormatOptions =
    date.getFullYear() === today.getFullYear()
      ? { month: "short", day: "numeric" }
      : { year: "numeric", month: "short", day: "numeric" };
  return new Intl.DateTimeFormat(undefined, options).format(date);
}

export function formatConversationDateLabels(
  timestamps: readonly (number | undefined)[],
): (string | null)[] {
  const seenDates = new Set<string>();
  const labels: (string | null)[] = [];
  let previousDate: string | null = null;
  let showedNewToday = false;
  const today = new Date().toDateString();

  for (const timestamp of timestamps) {
    if (timestamp == null) {
      previousDate = null;
      labels.push(null);
      continue;
    }
    const date = new Date(timestamp);
    if (!Number.isFinite(date.getTime())) {
      previousDate = null;
      labels.push(null);
      continue;
    }

    const dateKey = date.toDateString();
    if (dateKey === previousDate) {
      labels.push(null);
      continue;
    }
    previousDate = dateKey;

    if (dateKey === today && seenDates.has(dateKey)) {
      if (showedNewToday) {
        labels.push(null);
        continue;
      }
      showedNewToday = true;
      labels.push("New");
      continue;
    }

    seenDates.add(dateKey);
    labels.push(formatConversationDate(timestamp));
  }

  return labels;
}
