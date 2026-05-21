import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Sparkles } from "lucide-react";

const messages = [
  "You are doing better than you think. Every small step counts. 💚",
  "Your feelings are valid. It's okay to not be okay sometimes.",
  "You've survived 100% of your hardest days so far. That's strength.",
  "Be gentle with yourself today — you're growing through what you're going through.",
  "You don't have to be perfect to be worthy of love and kindness.",
  "Healing isn't linear. Setbacks don't erase your progress.",
  "You are allowed to rest. Resting is not quitting.",
  "Your worth is not measured by your productivity.",
  "It's brave to ask for help. It's brave to keep going. You are brave.",
  "Today, take one breath at a time. That's enough.",
  "You are not alone in this — even when it feels that way.",
  "The fact that you're trying matters more than you know.",
  "Your story isn't over. The next chapter can be softer.",
  "You deserve the same compassion you give to others.",
  "Small progress is still progress. Be proud of every step.",
  "Your mind is allowed to be quiet. You don't owe anyone your energy today.",
  "Feelings pass. This heaviness won't last forever.",
  "You are loved, even on the days you can't feel it.",
  "It's okay to take up space. You belong here.",
  "Tomorrow is a new chance. Tonight, just rest.",
  "You are more than your worst day, your worst thought, your worst moment.",
  "Healing happens in the in-between moments — a deep breath, a kind word to yourself.",
  "Your softness is your strength, not your weakness.",
  "There is nothing wrong with starting over. As many times as you need.",
  "You are worthy of joy — not because of what you do, but because you exist.",
  "Even on cloudy days, the sun is still there. So is your light.",
  "You don't have to carry it all alone today.",
  "Be patient with yourself. You're learning a new way to be.",
  "Your presence in this world matters. Yes, yours.",
  "Whatever you're feeling right now is allowed. Let it be, then let it pass.",
  "You are enough — just as you are, right now, in this moment.",
];

const DailyKindness = () => {
  const [message, setMessage] = useState("");
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const today = new Date();
    const dayOfYear = Math.floor(
      (today.getTime() - new Date(today.getFullYear(), 0, 0).getTime()) / 86400000
    );
    setMessage(messages[dayOfYear % messages.length]);

    const dismissedKey = `kindness-dismissed-${today.toDateString()}`;
    if (localStorage.getItem(dismissedKey) === "true") {
      setDismissed(true);
    }
  }, []);

  const handleDismiss = () => {
    const dismissedKey = `kindness-dismissed-${new Date().toDateString()}`;
    localStorage.setItem(dismissedKey, "true");
    setDismissed(true);
  };

  if (dismissed || !message) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: "easeOut" }}
      className="container mx-auto max-w-2xl px-6 pt-24"
    >
      <div className="relative bg-card/70 backdrop-blur-sm border border-primary/20 rounded-2xl p-6 shadow-lg shadow-primary/5">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
            <Sparkles className="w-5 h-5 text-primary" />
          </div>
          <div className="flex-1 space-y-1">
            <p className="text-xs font-medium text-primary uppercase tracking-wide">
              A kind reminder for today
            </p>
            <p className="text-foreground leading-relaxed">{message}</p>
          </div>
          <button
            onClick={handleDismiss}
            className="text-muted-foreground hover:text-foreground text-sm transition-colors"
            aria-label="Dismiss"
          >
            ✕
          </button>
        </div>
      </div>
    </motion.div>
  );
};

export default DailyKindness;
