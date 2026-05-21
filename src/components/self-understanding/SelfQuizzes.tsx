import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { format } from "date-fns";

interface QuizOption {
  text: string;
  score: number;
}

interface QuizQuestion {
  q: string;
  options: QuizOption[];
  multiSelect?: boolean;
}

interface QuizResult {
  min: number;
  max: number;
  title: string;
  message: string;
}

interface Quiz {
  id: string;
  title: string;
  description: string;
  questionPool: QuizQuestion[];
  questionCount: number;
  results: QuizResult[];
}

const quizzes: Quiz[] = [
  {
    id: "stress",
    title: "How stressed are you?",
    description: "A quick check-in to understand your stress level right now.",
    questionCount: 8,
    questionPool: [
      {
        q: "How often do you feel like there's too much on your plate?",
        multiSelect: true,
        options: [
          { text: "Rarely, I manage things okay", score: 0 },
          { text: "A few times a week", score: 1 },
          { text: "Almost every day", score: 2 },
          { text: "It feels constant", score: 3 },
        ],
      },
      {
        q: "What happens when you try to relax?",
        options: [
          { text: "I can relax pretty easily", score: 0 },
          { text: "It takes me a while to wind down", score: 1 },
          { text: "My mind keeps racing", score: 2 },
          { text: "I can't seem to relax at all", score: 3 },
        ],
      },
      {
        q: "How has your sleep been lately?",
        options: [
          { text: "Sleeping well most nights", score: 0 },
          { text: "Takes a while to fall asleep sometimes", score: 1 },
          { text: "I wake up a lot during the night", score: 2 },
          { text: "I barely get any rest", score: 3 },
        ],
      },
      {
        q: "How's your patience with people around you?",
        options: [
          { text: "Pretty normal", score: 0 },
          { text: "I get a bit snappy sometimes", score: 1 },
          { text: "I lose patience more than I'd like", score: 2 },
          { text: "Everything and everyone bothers me", score: 3 },
        ],
      },
      {
        q: "Do you get headaches, tight muscles, or stomach issues?",
        multiSelect: true,
        options: [
          { text: "Not really", score: 0 },
          { text: "Headaches now and then", score: 1 },
          { text: "Tight shoulders or neck often", score: 1 },
          { text: "Stomach feels off regularly", score: 2 },
          { text: "Multiple body issues most days", score: 3 },
        ],
      },
      {
        q: "How do you feel about your workload or daily tasks?",
        options: [
          { text: "It's manageable", score: 0 },
          { text: "It's a bit much but I get through it", score: 1 },
          { text: "I feel behind most of the time", score: 2 },
          { text: "I don't know where to start", score: 3 },
        ],
      },
      {
        q: "When was the last time you did something just for fun?",
        options: [
          { text: "Recently, I make time for it", score: 0 },
          { text: "A few days ago", score: 1 },
          { text: "I can't remember exactly", score: 2 },
          { text: "It's been a really long time", score: 3 },
        ],
      },
      {
        q: "How do you feel when you wake up in the morning?",
        options: [
          { text: "Ready to start the day", score: 0 },
          { text: "A bit tired but okay", score: 1 },
          { text: "Already dreading the day", score: 2 },
          { text: "I don't want to get up at all", score: 3 },
        ],
      },
      {
        q: "Do you feel like you have enough time for yourself?",
        options: [
          { text: "Yes, I make time", score: 0 },
          { text: "Sometimes, but not always", score: 1 },
          { text: "Rarely", score: 2 },
          { text: "Never, everything goes to others", score: 3 },
        ],
      },
      {
        q: "Which of these sound like you right now? (pick all that fit)",
        multiSelect: true,
        options: [
          { text: "I eat more or less than usual", score: 1 },
          { text: "I check my phone constantly", score: 1 },
          { text: "I feel tense in my body", score: 1 },
          { text: "I avoid things I need to do", score: 1 },
          { text: "None of these really", score: 0 },
        ],
      },
    ],
    results: [
      { min: 0, max: 7, title: "Low stress", message: "You seem to be handling things well. Keep doing the small things that help you feel balanced — they really add up." },
      { min: 8, max: 15, title: "Moderate stress", message: "You're carrying some weight right now. It might help to take a few minutes each day just for yourself — a walk, some deep breaths, or talking to someone you trust. You don't have to do everything at once." },
      { min: 16, max: 30, title: "High stress", message: "It sounds like things are really heavy right now. Please be gentle with yourself. Even 5 minutes of deep breathing can help in the moment. If it keeps feeling this way, talking to a counselor could make a real difference — you deserve that support." },
    ],
  },
  {
    id: "thought-patterns",
    title: "What are your thought patterns?",
    description: "Notice thinking habits that might be making things harder for you.",
    questionCount: 8,
    questionPool: [
      {
        q: "When something goes wrong, what usually comes to mind?",
        options: [
          { text: "It happens, I'll work through it", score: 0 },
          { text: "I think about what I could have done differently", score: 1 },
          { text: "I feel like things always go wrong for me", score: 2 },
          { text: "I blame myself completely", score: 3 },
        ],
      },
      {
        q: "When someone doesn't text you back, what do you think?",
        options: [
          { text: "They're probably busy", score: 0 },
          { text: "I wonder if I said something off", score: 1 },
          { text: "I feel like they don't want to talk to me", score: 2 },
          { text: "I feel like nobody really cares", score: 3 },
        ],
      },
      {
        q: "When you think about what's coming next in life, how does it feel?",
        options: [
          { text: "Mostly hopeful", score: 0 },
          { text: "A bit unsure", score: 1 },
          { text: "Worrying and uncertain", score: 2 },
          { text: "Like things won't improve", score: 3 },
        ],
      },
      {
        q: "After you make a mistake, what happens?",
        options: [
          { text: "I let it go pretty quickly", score: 0 },
          { text: "I think about it for a bit", score: 1 },
          { text: "I replay it over and over in my head", score: 2 },
          { text: "I feel terrible about myself", score: 3 },
        ],
      },
      {
        q: "How often do you compare yourself to others?",
        options: [
          { text: "Not much", score: 0 },
          { text: "Sometimes", score: 1 },
          { text: "A lot, and it brings me down", score: 2 },
          { text: "All the time, I feel like I'm falling behind", score: 3 },
        ],
      },
      {
        q: "When someone gives you a compliment, what's your reaction?",
        options: [
          { text: "I appreciate it and take it in", score: 0 },
          { text: "I smile but don't fully believe it", score: 1 },
          { text: "I think they're just being nice", score: 2 },
          { text: "I feel like they don't mean it", score: 3 },
        ],
      },
      {
        q: "Which of these do you catch yourself thinking? (pick all that fit)",
        multiSelect: true,
        options: [
          { text: "I should be doing better than this", score: 1 },
          { text: "Everyone else has it figured out", score: 1 },
          { text: "I'm not good enough", score: 2 },
          { text: "None of these really", score: 0 },
        ],
      },
      {
        q: "When you do something well, how do you feel?",
        options: [
          { text: "Proud of myself", score: 0 },
          { text: "Okay, but I focus on what I could do better", score: 1 },
          { text: "Like it was just luck", score: 2 },
          { text: "I don't notice the good things", score: 3 },
        ],
      },
      {
        q: "Do you feel like you need to be perfect at things?",
        options: [
          { text: "Not really, I'm okay with good enough", score: 0 },
          { text: "Sometimes I put too much pressure on myself", score: 1 },
          { text: "I feel like I need to get everything right", score: 2 },
          { text: "If it's not perfect, I feel like I failed", score: 3 },
        ],
      },
      {
        q: "When you're having a bad day, do you think it means your whole life is bad?",
        options: [
          { text: "No, bad days happen", score: 0 },
          { text: "Sometimes I feel that way", score: 1 },
          { text: "One bad thing can ruin my whole day", score: 2 },
          { text: "I feel like everything is always bad", score: 3 },
        ],
      },
    ],
    results: [
      { min: 0, max: 7, title: "Balanced thinking", message: "Your thought patterns seem pretty healthy. You handle setbacks well and don't let them take over. Keep this up!" },
      { min: 8, max: 15, title: "Some tricky patterns", message: "You sometimes fall into thinking traps like overthinking or being too hard on yourself. This is really normal. Try asking yourself: \"Is this thought actually true, or is my mind being harsh?\" Writing thoughts down can help you see them more clearly." },
      { min: 16, max: 30, title: "Tough thinking patterns", message: "Your mind seems to be really hard on you. These patterns — like all-or-nothing thinking and self-blame — are common, but they can make everything feel heavier. Techniques like writing down your thoughts and questioning them can really help. Talking to a therapist could guide you through this — you're not broken, your brain just picked up some habits that aren't helping." },
    ],
  },
  {
    id: "sadness",
    title: "Understanding how you feel",
    description: "Let's gently check in on where you're at right now.",
    questionCount: 8,
    questionPool: [
      {
        q: "How have you been feeling lately?",
        options: [
          { text: "I'm feeling good, not down at all", score: 0 },
          { text: "Just a bit off today", score: 1 },
          { text: "Down for a few days", score: 2 },
          { text: "Down for a couple of weeks", score: 3 },
          { text: "Down for a month or more", score: 3 },
        ],
      },
      {
        q: "Do you still enjoy the things you used to like?",
        options: [
          { text: "Yes, mostly", score: 0 },
          { text: "Sometimes, but not as much", score: 1 },
          { text: "Not really", score: 2 },
          { text: "Nothing feels fun anymore", score: 3 },
        ],
      },
      {
        q: "How's your energy?",
        options: [
          { text: "Pretty normal", score: 0 },
          { text: "A bit low", score: 1 },
          { text: "Tired most of the time", score: 2 },
          { text: "I can barely get through the day", score: 3 },
        ],
      },
      {
        q: "How do you feel about being around people?",
        options: [
          { text: "I like spending time with others", score: 0 },
          { text: "I'm fine either way", score: 1 },
          { text: "I like being alone most of the time", score: 2 },
          { text: "I feel very alone even around people", score: 3 },
        ],
      },
      {
        q: "Do you feel like things can get better?",
        options: [
          { text: "Yes, I think so", score: 0 },
          { text: "I hope so", score: 1 },
          { text: "I'm not sure", score: 2 },
          { text: "It's hard to see that right now", score: 3 },
        ],
      },
      {
        q: "How has your appetite been?",
        options: [
          { text: "Normal", score: 0 },
          { text: "Eating a bit more or less than usual", score: 1 },
          { text: "My eating habits have changed a lot", score: 2 },
          { text: "I barely eat or I eat way too much", score: 3 },
        ],
      },
      {
        q: "How easy is it for you to focus on things?",
        options: [
          { text: "I can focus fine", score: 0 },
          { text: "I get distracted a bit more", score: 1 },
          { text: "It's really hard to concentrate", score: 2 },
          { text: "I can't focus on anything", score: 3 },
        ],
      },
      {
        q: "Which of these feel true for you right now? (pick all that fit)",
        multiSelect: true,
        options: [
          { text: "I cry more than usual", score: 1 },
          { text: "I feel heavy or slow", score: 1 },
          { text: "I've lost interest in my hobbies", score: 1 },
          { text: "I feel numb", score: 2 },
          { text: "None of these", score: 0 },
        ],
      },
      {
        q: "Do you find yourself thinking about the past a lot?",
        options: [
          { text: "Not really", score: 0 },
          { text: "Sometimes", score: 1 },
          { text: "A lot, and it makes me sad", score: 2 },
          { text: "I'm stuck in the past", score: 3 },
        ],
      },
      {
        q: "How do you feel about yourself right now?",
        options: [
          { text: "I feel okay about who I am", score: 0 },
          { text: "I have some doubts", score: 1 },
          { text: "I don't feel good about myself", score: 2 },
          { text: "I feel worthless", score: 3 },
        ],
      },
    ],
    results: [
      { min: 0, max: 7, title: "Mild low mood", message: "It sounds like you're going through a rough patch, but you still have energy and hope. Be kind to yourself — do something small that brings you comfort today." },
      { min: 8, max: 15, title: "Moderate low mood", message: "You're carrying some real heaviness. This isn't easy, and it's okay to not be okay. Try talking to someone you trust, writing about how you feel, or just stepping outside for a few minutes. Small steps matter." },
      { min: 16, max: 30, title: "Significant low mood", message: "It sounds like you're really struggling, and I'm sorry you're going through this. Please know this doesn't have to be permanent. Reaching out to a counselor, therapist, or helpline like 988 (Suicide & Crisis Lifeline) can make a real difference. You deserve help and support." },
    ],
  },
  {
    id: "anxiety",
    title: "Understanding your worries",
    description: "A gentle check-in on how much worry is affecting your day.",
    questionCount: 8,
    questionPool: [
      {
        q: "How often do you feel worried or nervous?",
        options: [
          { text: "Rarely", score: 0 },
          { text: "A few times a week", score: 1 },
          { text: "Almost every day", score: 2 },
          { text: "It feels like it never stops", score: 3 },
        ],
      },
      {
        q: "When you're worried, can you calm yourself down?",
        options: [
          { text: "Usually, yes", score: 0 },
          { text: "It takes some effort", score: 1 },
          { text: "It's really hard to", score: 2 },
          { text: "I feel stuck in it", score: 3 },
        ],
      },
      {
        q: "Do you worry about things that might not even happen?",
        options: [
          { text: "Not usually", score: 0 },
          { text: "Sometimes", score: 1 },
          { text: "Often", score: 2 },
          { text: "All the time", score: 3 },
        ],
      },
      {
        q: "Does worry affect your body? (pick all that fit)",
        multiSelect: true,
        options: [
          { text: "Racing heart", score: 1 },
          { text: "Tight chest or hard to breathe", score: 1 },
          { text: "Sweaty hands or shaking", score: 1 },
          { text: "Upset stomach", score: 1 },
          { text: "None of these", score: 0 },
        ],
      },
      {
        q: "How does worry affect your daily life?",
        options: [
          { text: "It doesn't really", score: 0 },
          { text: "It slows me down sometimes", score: 1 },
          { text: "It stops me from doing things I want to do", score: 2 },
          { text: "It controls most of my decisions", score: 3 },
        ],
      },
      {
        q: "Do you avoid certain situations because of worry?",
        options: [
          { text: "Not really", score: 0 },
          { text: "Sometimes", score: 1 },
          { text: "Quite often", score: 2 },
          { text: "I avoid a lot of things", score: 3 },
        ],
      },
      {
        q: "How well are you sleeping?",
        options: [
          { text: "Fine", score: 0 },
          { text: "It takes a while to fall asleep", score: 1 },
          { text: "I lie awake worrying", score: 2 },
          { text: "I barely sleep because of worry", score: 3 },
        ],
      },
      {
        q: "Do you feel safe most of the time?",
        options: [
          { text: "Yes", score: 0 },
          { text: "Mostly, but sometimes I feel uneasy", score: 1 },
          { text: "I often feel on edge", score: 2 },
          { text: "I feel unsafe a lot", score: 3 },
        ],
      },
      {
        q: "Can you enjoy the present moment?",
        options: [
          { text: "Usually, yes", score: 0 },
          { text: "Sometimes, but my mind wanders", score: 1 },
          { text: "It's hard, I'm always thinking ahead", score: 2 },
          { text: "I can't, my mind won't stop", score: 3 },
        ],
      },
      {
        q: "How do you feel about asking for help?",
        options: [
          { text: "I'm comfortable asking", score: 0 },
          { text: "I can but it feels hard", score: 1 },
          { text: "I don't like to bother people", score: 2 },
          { text: "I feel like I should handle everything alone", score: 3 },
        ],
      },
    ],
    results: [
      { min: 0, max: 7, title: "Low anxiety", message: "Your worry levels seem manageable. Keep doing the things that help you stay grounded — they matter more than you think." },
      { min: 8, max: 15, title: "Moderate anxiety", message: "Worry is taking up some real space in your life. Simple things like deep breathing (breathe in for 4, hold for 7, out for 8) or grounding exercises can help calm your nervous system. You don't have to figure everything out alone." },
      { min: 16, max: 30, title: "High anxiety", message: "It sounds like worry is really weighing on you. This level of anxiety is tough to carry by yourself. Talking to a counselor or therapist could really help — they can teach you tools to manage it. In the meantime, try the 5-4-3-2-1 grounding exercise: name 5 things you see, 4 you hear, 3 you touch, 2 you smell, 1 you taste." },
    ],
  },
  {
    id: "self-care",
    title: "How well are you taking care of yourself?",
    description: "Check in on the basics that keep you going.",
    questionCount: 7,
    questionPool: [
      {
        q: "Are you drinking enough water?",
        options: [
          { text: "Yes, I stay hydrated", score: 0 },
          { text: "I forget sometimes", score: 1 },
          { text: "I barely drink water", score: 2 },
        ],
      },
      {
        q: "How often do you move your body (walk, stretch, exercise)?",
        options: [
          { text: "Most days", score: 0 },
          { text: "A few times a week", score: 1 },
          { text: "Rarely", score: 2 },
          { text: "Almost never", score: 3 },
        ],
      },
      {
        q: "Are you eating regular meals?",
        options: [
          { text: "Yes, pretty consistently", score: 0 },
          { text: "I skip meals sometimes", score: 1 },
          { text: "My eating is all over the place", score: 2 },
        ],
      },
      {
        q: "When was the last time you spent time outdoors?",
        options: [
          { text: "Today", score: 0 },
          { text: "Yesterday", score: 1 },
          { text: "A few days ago", score: 2 },
          { text: "I can't remember", score: 3 },
        ],
      },
      {
        q: "Do you take breaks during the day?",
        options: [
          { text: "Yes, I take regular breaks", score: 0 },
          { text: "Sometimes", score: 1 },
          { text: "I keep going until I'm exhausted", score: 2 },
        ],
      },
      {
        q: "Which of these have you done this week? (pick all that fit)",
        multiSelect: true,
        options: [
          { text: "Talked to a friend or family member", score: 0 },
          { text: "Did something I enjoy", score: 0 },
          { text: "Got enough sleep most nights", score: 0 },
          { text: "None of these", score: 3 },
        ],
      },
      {
        q: "Do you feel like you matter to the people around you?",
        options: [
          { text: "Yes, I feel cared about", score: 0 },
          { text: "I think so, but I'm not always sure", score: 1 },
          { text: "I don't feel very important to anyone", score: 2 },
        ],
      },
      {
        q: "How much screen time do you get before bed?",
        options: [
          { text: "I put my phone away early", score: 0 },
          { text: "I scroll for a bit then sleep", score: 1 },
          { text: "I'm on my phone until I pass out", score: 2 },
        ],
      },
    ],
    results: [
      { min: 0, max: 5, title: "Good self-care", message: "You're doing a nice job looking after yourself. Keep it up — these basics really do make a difference in how you feel overall." },
      { min: 6, max: 11, title: "Could use some attention", message: "Some of your self-care basics are slipping. Try picking just one thing to focus on this week — maybe drinking more water or taking a short walk each day. Small changes add up." },
      { min: 12, max: 24, title: "Time to take care of you", message: "It sounds like you've been putting yourself last. You deserve the same care you give others. Start with one tiny thing today — drink a glass of water, step outside for 2 minutes, or just take 3 deep breaths. You're worth it." },
    ],
  },
];

// Shuffle and pick N questions deterministically per day
function pickQuestions(pool: QuizQuestion[], count: number): QuizQuestion[] {
  const seed = new Date().toISOString().slice(0, 10);
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0;
  }
  const shuffled = [...pool].sort((a, b) => {
    const ha = ((hash * 31 + a.q.length) | 0) - ((hash * 31 + b.q.length) | 0);
    return ha;
  });
  return shuffled.slice(0, Math.min(count, pool.length));
}

interface QuizHistory {
  id: string;
  quiz_type: string;
  score: number;
  created_at: string;
}

interface SelfQuizzesProps {
  userId: string;
}

const SelfQuizzes = ({ userId }: SelfQuizzesProps) => {
  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [activeQuestions, setActiveQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<number, number[]>>({}); // qi -> selected option indices
  const [result, setResult] = useState<{ title: string; message: string } | null>(null);
  const [history, setHistory] = useState<QuizHistory[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadHistory();
  }, [userId]);

  const loadHistory = async () => {
    const { data } = await supabase
      .from("quiz_responses")
      .select("id, quiz_type, score, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(20);
    if (data) setHistory(data as QuizHistory[]);
  };

  const startQuiz = (quiz: Quiz) => {
    const questions = pickQuestions(quiz.questionPool, quiz.questionCount);
    setActiveQuiz(quiz);
    setActiveQuestions(questions);
    setAnswers({});
    setResult(null);
  };

  const toggleAnswer = (qi: number, optionIndex: number, isMulti: boolean) => {
    setAnswers((prev) => {
      const current = prev[qi] || [];
      if (isMulti) {
        if (current.includes(optionIndex)) {
          return { ...prev, [qi]: current.filter((i) => i !== optionIndex) };
        }
        return { ...prev, [qi]: [...current, optionIndex] };
      }
      return { ...prev, [qi]: [optionIndex] };
    });
  };

  const submitQuiz = async () => {
    if (!activeQuiz) return;
    const totalScore = Object.entries(answers).reduce((sum, [qi, optIndices]) => {
      const question = activeQuestions[parseInt(qi)];
      return sum + optIndices.reduce((s, oi) => s + (question?.options[oi]?.score ?? 0), 0);
    }, 0);
    const matched = activeQuiz.results.find((r) => totalScore >= r.min && totalScore <= r.max);
    if (matched) setResult(matched);

    setSaving(true);
    await supabase.from("quiz_responses").insert({
      user_id: userId,
      quiz_type: activeQuiz.id,
      score: totalScore,
      answers: answers as any,
    });
    setSaving(false);
    loadHistory();
  };

  const allAnswered = activeQuestions.length > 0 &&
    activeQuestions.every((_, i) => (answers[i]?.length ?? 0) > 0);

  if (result && activeQuiz) {
    return (
      <div className="space-y-4">
        <Card className="border-border/50">
          <CardHeader>
            <CardTitle className="font-display text-lg">{result.title}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground leading-relaxed">{result.message}</p>
            <div className="flex gap-2">
              <Button variant="calm" onClick={() => { setActiveQuiz(null); setResult(null); }}>
                Back to quizzes
              </Button>
              <Button variant="calm-outline" onClick={() => startQuiz(activeQuiz)}>
                Try again
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (activeQuiz) {
    return (
      <div className="space-y-4">
        <Card className="border-border/50">
          <CardHeader>
            <CardTitle className="font-display text-lg">{activeQuiz.title}</CardTitle>
            <CardDescription>{activeQuiz.description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {activeQuestions.map((q, qi) => (
              <div key={qi} className="space-y-3">
                <p className="text-sm font-medium text-foreground">
                  {qi + 1}. {q.q}
                </p>
                <div className="space-y-2">
                  {q.options.map((opt, oi) => {
                    const isMulti = q.multiSelect === true;
                    const isChecked = (answers[qi] || []).includes(oi);
                    
                    return (
                      <div
                        key={oi}
                        className={`flex items-center gap-3 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                          isChecked
                            ? "border-primary/40 bg-primary/5"
                            : "border-border/30 hover:bg-muted/30"
                        }`}
                        onClick={() => toggleAnswer(qi, oi, isMulti)}
                      >
                        <Checkbox
                          checked={isChecked}
                          className="pointer-events-none"
                        />
                        <Label className="text-sm text-muted-foreground cursor-pointer flex-1">
                          {opt.text}
                        </Label>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
            <Button variant="calm" onClick={submitQuiz} disabled={!allAnswered || saving} className="w-full">
              See my results
            </Button>
          </CardContent>
        </Card>
        <Button variant="ghost" onClick={() => setActiveQuiz(null)} className="text-muted-foreground">
          ← Back to quizzes
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        {quizzes.map((quiz) => (
          <Card
            key={quiz.id}
            className="border-border/50 hover:shadow-md transition-shadow cursor-pointer"
            onClick={() => startQuiz(quiz)}
          >
            <CardContent className="pt-4 pb-4">
              <h3 className="text-sm font-semibold text-foreground">{quiz.title}</h3>
              <p className="text-xs text-muted-foreground mt-1">{quiz.description}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {history.length > 0 && (
        <Card className="border-border/50">
          <CardHeader className="pb-2">
            <CardTitle className="font-display text-lg">Past Results</CardTitle>
            <CardDescription className="text-xs">
              The score shows how strong the feelings were — lower means you're doing okay, higher means things feel heavier.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {history.map((h) => {
              const quiz = quizzes.find((q) => q.id === h.quiz_type);
              const matched = quiz?.results.find((r) => h.score >= r.min && h.score <= r.max);
              const maxScore = quiz?.results[quiz.results.length - 1]?.max ?? 30;
              return (
                <div key={h.id} className="flex items-center justify-between p-2 rounded-lg hover:bg-muted/30">
                  <div>
                    <p className="text-sm text-foreground">{quiz?.title || h.quiz_type}</p>
                    <p className="text-xs text-muted-foreground">
                      {matched?.title} · {format(new Date(h.created_at), "MMM d, yyyy")}
                    </p>
                  </div>
                  <span className="text-xs text-primary font-medium" title="Higher score = stronger feelings">
                    {h.score} / {maxScore}
                  </span>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default SelfQuizzes;
