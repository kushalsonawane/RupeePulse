/**
 * Predictive Analytics & Insights Engine
 * Provides statistical estimates, flags unusual expenses, and gives feedback.
 */

/**
 * Predict next month's total spending based on the current month's transactions.
 * @param {Array} transactions - List of debit transactions for the current month
 * @returns {number} Projected spending
 */
export const calculateProjection = (transactions = [], monthlyBudget = 20000) => {
  if (transactions.length === 0) return 0;

  // Filter only debits
  const debits = transactions.filter((t) => t.type === "debit");
  if (debits.length === 0) return 0;

  const totalSpentSoFar = debits.reduce((acc, t) => acc + t.amount, 0);

  // Calculate days passed in current month
  const now = new Date();
  const daysPassed = now.getDate();
  const totalDays = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

  // Project daily average to the whole month
  const dailyAverage = totalSpentSoFar / Math.max(daysPassed, 1);
  return Math.round(dailyAverage * totalDays);
};

/**
 * Identify outlier/unusual expenses (e.g. transactions that are > 2x the standard average).
 * @param {Array} transactions - All transactions
 * @returns {Array} Outlier transaction objects
 */
export const detectAnomalies = (transactions = []) => {
  const debits = transactions.filter((t) => t.type === "debit");
  if (debits.length < 5) return []; // Need some sample size

  const amounts = debits.map((t) => t.amount);
  const average = amounts.reduce((a, b) => a + b, 0) / amounts.length;

  // An anomaly is defined as a debit transaction that is 2.5x the average transaction amount
  return debits.filter((t) => t.amount > average * 2.5);
};

/**
 * Generate smart personalized insights based on current budget limits.
 * @param {object} categorySpent - Map of category -> amount spent
 * @param {object} budgets - Map of category -> budget limit
 * @returns {Array} List of insight strings with sentiment/importance
 */
export const generateInsights = (categorySpent = {}, budgets = {}) => {
  const insights = [];

  // Default fallback limits if user has no customized budgets
  const defaultBudgets = {
    food: 5000, travel: 3000, bills: 5000,
    shopping: 3000, entertainment: 2000, others: 2000,
  };

  const activeBudgets = { ...defaultBudgets, ...budgets };

  Object.entries(categorySpent).forEach(([cat, spent]) => {
    const budget = activeBudgets[cat] || 1;
    const ratio = spent / budget;

    if (ratio >= 1.0) {
      insights.push({
        type: "danger",
        category: cat,
        text: `You have exceeded your ${cat.toUpperCase()} budget by ₹${Math.round(spent - budget)}! Hold off on any extra spending here.`,
      });
    } else if (ratio >= 0.8) {
      insights.push({
        type: "warning",
        category: cat,
        text: `Your ${cat} spending is at ${Math.round(ratio * 100)}% of your limit. You have ₹${Math.round(budget - spent)} left.`,
      });
    }
  });

  // Category specific tips
  if ((categorySpent.food || 0) > (activeBudgets.food || 5000) * 0.5) {
    insights.push({
      type: "tip",
      category: "food",
      text: "Cook at home or use grocery apps instead of ordering out to save around ₹1,200 this week.",
    });
  }

  if ((categorySpent.shopping || 0) > (activeBudgets.shopping || 3000) * 0.6) {
    insights.push({
      type: "tip",
      category: "shopping",
      text: "Try the 48-hour rule: Keep items in your cart for 2 days before buying. Saves up to 30% on impulse purchases.",
    });
  }

  // General encouraging tip if clean slate
  if (insights.length === 0) {
    insights.push({
      type: "success",
      category: "general",
      text: "Great job! Your spending is well within your budget limits so far. Keep it up!",
    });
  }

  return insights;
};
