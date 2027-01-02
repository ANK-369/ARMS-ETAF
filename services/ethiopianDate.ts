export const ETHIOPIAN_MONTHS = [
  "Meskerem", "Tikimt", "Hidar", "Tahsas", "Tir", "Yekatit",
  "Megabit", "Miazia", "Genbot", "Sene", "Hamle", "Nehasse", "Pagume"
];

export const ETHIOPIAN_MONTHS_AMHARIC = [
  "መስከረም", "ጥቅምት", "ህዳር", "ታህሳስ", "ጥር", "የካቲት",
  "መጋቢት", "ሚያዚያ", "ግንቦት", "ሰኔ", "ሐምሌ", "ነሐሴ", "ጳጉሜ"
];

/**
 * ማንኛውንም የካላንደር ቀን (Gregorian Date) ወደ ትክክለኛ የኢትዮጵያ ቀን የሚቀይር ረዳት ፈንክሽን
 */
export const gregorianToEthiopian = (gDate: Date) => {
  const year = gDate.getFullYear();
  const month = gDate.getMonth() + 1; // JS 0-11 ስለሚቆጥር 1 እንጨምራለን
  const day = gDate.getDate();

  // 1. Julian Day Number (JDN) ማስላት
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  const jdn = day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;

  // 2. ከJDN ወደ ኢትዮጵያ ዘመን አቆጣጠር መቀየር (Epoch: 1723856)
  const cn = jdn - 1723856;
  const ethYear = Math.floor((4 * cn + 3) / 1461);
  const r = cn - Math.floor((1461 * ethYear) / 4);
  const ethMonth = Math.floor(r / 30) + 1;
  const ethDay = (r % 30) + 1;

  return { year: ethYear, month: ethMonth, day: ethDay };
};

// Returns current Ethiopian Date accurately based on Julian Day Number
export const getCurrentEthiopianDate = () => {
  const today = new Date();
  const { year, month, day } = gregorianToEthiopian(today);
  
  // ሁልጊዜ 2 ዲጂት እንዲሆን (YYYY-MM-DD ፎርማትን ለመጠበቅ)
  const monthStr = month.toString().padStart(2, '0');
  const dayStr = day.toString().padStart(2, '0');
  
  return `${year}-${monthStr}-${dayStr}`; 
};

export const formatEthiopianDate = (dateString: string, lang: 'en' | 'am' = 'en') => {
  if (!dateString) return "-";
  try {
    const parts = dateString.split('-');
    if (parts.length !== 3) return dateString;
    
    const year = parts[0];
    const monthIndex = parseInt(parts[1]) - 1;
    const day = parts[2];

    const months = lang === 'am' ? ETHIOPIAN_MONTHS_AMHARIC : ETHIOPIAN_MONTHS;
    const monthName = months[monthIndex] || "Unknown";
    return `${monthName} ${day}, ${year}`;
  } catch (e) {
    return dateString;
  }
};

/**
 * Checks if two Ethiopian date strings (YYYY-MM-DD) belong to the same Month and Year.
 * Used for Monthly Reset logic.
 */
export const isSameMonth = (date1: string, date2: string) => {
    if (!date1 || !date2) return false;
    const p1 = date1.split('-');
    const p2 = date2.split('-');
    if (p1.length < 2 || p2.length < 2) return false;
    return p1[0] === p2[0] && p1[1] === p2[1]; // Compare Year and Month
};

/**
 * Checks if the currentDate falls within the start and end range (inclusive).
 * Used for Manpower Active Status.
 * String comparison works for ISO-like format (YYYY-MM-DD).
 */
export const isActiveDate = (currentDate: string, startDate: string, endDate: string) => {
    if (!startDate || !endDate || !currentDate) return false;
    return currentDate >= startDate && currentDate <= endDate;
};

export const isEthiopianLeapYear = (year: number | string): boolean => {
  const y = typeof year === 'string' ? parseInt(year) : year;
  return y % 4 === 3;
};

export const getDaysInEthiopianMonth = (year: number | string, month: number | string): number => {
  const m = typeof month === 'string' ? parseInt(month) : month;
  if (m === 13) {
    return isEthiopianLeapYear(year) ? 6 : 5;
  }
  return 30;
};

export const ethiopianDateToDayNumber = (dateString: string): number | null => {
  if (!dateString) return null;
  const parts = dateString.trim().split('-');
  if (parts.length !== 3) return null;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day) || month < 1 || month > 13 || day < 1) {
    return null;
  }
  const maxDays = getDaysInEthiopianMonth(year, month);
  if (day > maxDays) return null;
  return Math.floor((1461 * year) / 4) + (month - 1) * 30 + (day - 1);
};

export const calculateEthiopianAbsentDays = (stopDate: string, returnDate: string): number | null => {
  const startNum = ethiopianDateToDayNumber(stopDate);
  const endNum = ethiopianDateToDayNumber(returnDate);
  if (startNum === null || endNum === null) return null;
  if (endNum <= startNum) return null;
  return endNum - startNum - 1;
};

export const addDaysToEthiopianDate = (dateString: string, daysToAdd: number): string => {
  const parts = dateString.trim().split('-');
  if (parts.length !== 3) return dateString;
  let year = parseInt(parts[0], 10);
  let month = parseInt(parts[1], 10);
  let day = parseInt(parts[2], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return dateString;
  let remaining = daysToAdd;
  while (remaining > 0) {
    const maxDays = getDaysInEthiopianMonth(year, month);
    if (day + remaining <= maxDays) {
      day += remaining;
      remaining = 0;
    } else {
      remaining -= (maxDays - day + 1);
      day = 1;
      month += 1;
      if (month > 13) {
        month = 1;
        year += 1;
      }
    }
  }
  return `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
};

export const addMonthsToEthiopianDate = (dateString: string, monthsToAdd: number): string => {
  if (!dateString || !monthsToAdd || monthsToAdd <= 0) return dateString;
  const parts = dateString.trim().split('-');
  if (parts.length !== 3) return dateString;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day) || month < 1 || month > 13) return dateString;

  if (month === 13) {
    return addDaysToEthiopianDate(dateString, monthsToAdd * 30);
  }

  const totalMonths = year * 12 + (month - 1) + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const maxDays = getDaysInEthiopianMonth(targetYear, targetMonth);
  const targetDay = Math.min(day, maxDays);

  return `${targetYear}-${targetMonth.toString().padStart(2, '0')}-${targetDay.toString().padStart(2, '0')}`;
};

export const getRemainingEthiopianDays = (
  endDate: string,
  referenceDate: string = getCurrentEthiopianDate()
): number | null => {
  const endNum = ethiopianDateToDayNumber(endDate);
  const refNum = ethiopianDateToDayNumber(referenceDate);
  if (endNum === null || refNum === null) return null;
  return Math.max(0, endNum - refNum);
};

export const subtractOneDay = (dateString: string): string => {
  if (!dateString) return dateString;
  const parts = dateString.trim().split('-');
  if (parts.length !== 3) return dateString;
  let year = parseInt(parts[0], 10);
  let month = parseInt(parts[1], 10);
  let day = parseInt(parts[2], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day) || month < 1 || month > 13 || day < 1) {
    return dateString;
  }
  const maxDays = getDaysInEthiopianMonth(year, month);
  if (day > maxDays) return dateString;
  if (day > 1) {
    day -= 1;
  } else if (month > 1) {
    month -= 1;
    day = getDaysInEthiopianMonth(year, month);
  } else {
    year -= 1;
    month = 13;
    day = getDaysInEthiopianMonth(year, 13);
  }
  return `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
};

export const getCommitteeTermEndDate = (startDate: string, months: number): string => {
  if (!startDate || !months || months <= 0) return startDate;
  const afterMonths = addMonthsToEthiopianDate(startDate, months);
  return subtractOneDay(afterMonths);
};

/**
 * Converts an Ethiopian calendar date (year, month 1..13, day 1..30/5/6) to Gregorian { year, month, day }
 * using the exact inverse of gregorianToEthiopian (JDN epoch 1723856).
 */
export const ethiopianToGregorian = (
  ethYear: number,
  ethMonth: number,
  ethDay: number
): { year: number; month: number; day: number } | null => {
  if (
    !Number.isInteger(ethYear) ||
    !Number.isInteger(ethMonth) ||
    !Number.isInteger(ethDay) ||
    ethMonth < 1 ||
    ethMonth > 13 ||
    ethDay < 1
  ) {
    return null;
  }
  const maxDays = getDaysInEthiopianMonth(ethYear, ethMonth);
  if (ethDay > maxDays) return null;

  const jdn = 1723856 + Math.floor((1461 * ethYear) / 4) + (ethMonth - 1) * 30 + (ethDay - 1);
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return { year, month, day };
};

export const ethiopianToGregorianDateString = (ethYmd: string): string | null => {
  if (!ethYmd) return null;
  const parts = ethYmd.trim().split('-');
  if (parts.length !== 3) return null;
  const ethYear = parseInt(parts[0], 10);
  const ethMonth = parseInt(parts[1], 10);
  const ethDay = parseInt(parts[2], 10);
  if (Number.isNaN(ethYear) || Number.isNaN(ethMonth) || Number.isNaN(ethDay)) return null;
  const greg = ethiopianToGregorian(ethYear, ethMonth, ethDay);
  if (!greg) return null;
  return `${greg.year.toString().padStart(4, '0')}-${greg.month.toString().padStart(2, '0')}-${greg.day.toString().padStart(2, '0')}`;
};

export const gregorianToEthiopianDateString = (gregYmd: string): string | null => {
  if (!gregYmd) return null;
  const datePart = gregYmd.trim().slice(0, 10);
  const match = datePart.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const gYear = parseInt(match[1], 10);
  const gMonth = parseInt(match[2], 10);
  const gDay = parseInt(match[3], 10);
  if (Number.isNaN(gYear) || Number.isNaN(gMonth) || Number.isNaN(gDay)) return null;
  const gDate = new Date(gYear, gMonth - 1, gDay);
  if (
    gDate.getFullYear() !== gYear ||
    gDate.getMonth() !== gMonth - 1 ||
    gDate.getDate() !== gDay
  ) {
    return null;
  }
  const { year, month, day } = gregorianToEthiopian(gDate);
  return `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
};
