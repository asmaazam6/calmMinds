import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { Heart, MessageCircle, Shield, Leaf } from "lucide-react";
import { motion } from "framer-motion";
import type { Variants } from "framer-motion";
import Navbar from "@/components/Navbar";
import Disclaimer from "@/components/Disclaimer";
import DailyKindness from "@/components/DailyKindness";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.15, duration: 0.6, ease: "easeOut" as const },
  }),
};

const features = [
  {
    icon: MessageCircle,
    title: "Talk Freely",
    description: "Share your thoughts in a safe, judgment-free space with our supportive AI companion.",
  },
  {
    icon: Shield,
    title: "Private & Safe",
    description: "Your conversations are personal. We prioritize your privacy and emotional safety.",
  },
  {
    icon: Leaf,
    title: "Always Here",
    description: "Available whenever you need a moment of relaxation — day or night, no appointment needed.",
  },
];

const Index = () => {
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setIsLoggedIn(!!session);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
      setIsLoggedIn(!!session);
    });
    return () => subscription.unsubscribe();
  }, []);

  return (
    <div className="min-h-screen gradient-calm">
      <Navbar />
      {isLoggedIn && <DailyKindness />}

      {/* Hero */}
      <section className="pt-32 pb-20 px-6">
        <div className="container mx-auto max-w-3xl text-center">
          <motion.div
            initial="hidden"
            animate="visible"
            className="space-y-8"
          >
            <motion.div variants={fadeUp} custom={0}>
              <div className="inline-flex items-center gap-2 bg-primary/10 text-primary px-4 py-2 rounded-full text-sm font-medium mb-6">
                <Heart className="w-4 h-4" />
                Your safe space for mental wellness
              </div>
            </motion.div>

            <motion.h1
              variants={fadeUp}
              custom={1}
              className="font-display text-5xl md:text-6xl font-semibold text-foreground leading-tight"
            >
              A Safe place to Relax,{" "}
              <span className="text-primary">breathe</span> and{" "}
              <span className="text-primary">be heard</span>
            </motion.h1>

            <motion.p
              variants={fadeUp}
              custom={2}
              className="text-lg text-muted-foreground max-w-xl mx-auto leading-relaxed"
            >
              When life feels hard, sometimes all you need is a safe space. 
              Talk to our AI companion — it listens without judgment and responds with care.
            </motion.p>

            <motion.div variants={fadeUp} custom={3} className="flex gap-4 justify-center pt-2">
              <Button variant="calm" size="lg" asChild>
                <Link to="/signup">Start your journey</Link>
              </Button>
            </motion.div>
          </motion.div>

          {/* Breathing circle */}
          <motion.div
            variants={fadeUp}
            custom={4}
            initial="hidden"
            animate="visible"
            className="mt-20 flex justify-center"
          >
            <div className="relative">
              <div className="w-32 h-32 rounded-full bg-primary/10 animate-breathe" />
              <div className="absolute inset-4 rounded-full bg-primary/15 animate-breathe" style={{ animationDelay: "1s" }} />
              <div className="absolute inset-8 rounded-full bg-primary/20 animate-breathe" style={{ animationDelay: "2s" }} />
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features */}
      <section className="py-20 px-6">
        <div className="container mx-auto max-w-4xl">
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-100px" }}
            className="grid md:grid-cols-3 gap-8"
          >
            {features.map((feature, i) => (
              <motion.div
                key={feature.title}
                variants={fadeUp}
                custom={i}
                className="bg-card/60 backdrop-blur-sm border border-border/50 rounded-2xl p-6 text-center space-y-4 hover:shadow-lg hover:shadow-primary/5 transition-shadow duration-300"
              >
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
                  <feature.icon className="w-6 h-6 text-primary" />
                </div>
                <h3 className="font-display text-xl font-semibold text-foreground">{feature.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{feature.description}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Disclaimer */}
      <section className="pb-20 px-6">
        <Disclaimer />
      </section>

      {/* Footer */}
      <footer className="border-t border-border/50 py-8 px-6 text-center">
        <p className="text-sm text-muted-foreground">
          Made with <Heart className="w-3 h-3 inline text-primary" /> for your wellbeing
        </p>
      </footer>
    </div>
  );
};

export default Index;
