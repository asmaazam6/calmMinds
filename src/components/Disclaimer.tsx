import { AlertTriangle } from "lucide-react";

const Disclaimer = () => (
  <div className="bg-calm-warm/50 border border-border rounded-xl p-4 flex items-start gap-3 max-w-2xl mx-auto">
    <AlertTriangle className="w-5 h-5 text-muted-foreground mt-0.5 shrink-0" />
    <p className="text-sm text-muted-foreground leading-relaxed">
      <strong className="text-foreground">Disclaimer:</strong> MindfulSpace is not a substitute for professional mental health care. 
      If you are in crisis, please contact a licensed professional or call your local emergency services. 
      This app provides AI-based support for general wellbeing only.
    </p>
  </div>
);

export default Disclaimer;
