// The money logic, used by both the server and the React app. No database here, so it is easy to test.

// 10000 paise between 3 people -> [3334, 3333, 3333].
// Leftover paise go to the first people, so the total is always exact.
export function splitEqually(amount, people) {
  const base = Math.floor(amount / people);
  const leftover = amount % people;
  return Array.from({ length: people }, (_, i) => base + (i < leftover ? 1 : 0));
}

// Balance above zero: the group owes this person. Below zero: they owe the group.
export function computeBalances(memberIds, expenses, payments) {
  const balance = new Map(memberIds.map((id) => [id, 0]));
  const add = (id, amount) => balance.set(id, balance.get(id) + amount);

  for (const expense of expenses) {
    add(expense.paidBy, expense.amount);
    for (const split of expense.splits) add(split.memberId, -split.share);
  }
  for (const payment of payments) {
    add(payment.from, payment.amount);
    add(payment.to, -payment.amount);
  }
  return balance;
}

// Greedy method: the person who owes most pays the person owed most, then repeat.
// Every payment brings at least one person to zero, so n people need at most n - 1.
// It is short, but not always the shortest possible (see the README).
export function simplifyDebts(balance) {
  const people = [...balance].map(([id, amount]) => ({ id, amount }));
  const result = [];

  while (true) {
    let debtor = people[0];
    let creditor = people[0];
    for (const person of people) {
      if (person.amount < debtor.amount) debtor = person;
      if (person.amount > creditor.amount) creditor = person;
    }
    if (!debtor || debtor.amount === 0) return result;

    const amount = Math.min(-debtor.amount, creditor.amount);
    debtor.amount += amount;
    creditor.amount -= amount;
    result.push({ from: debtor.id, to: creditor.id, amount });
  }
}
