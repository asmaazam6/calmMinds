import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Heart } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import PasswordInput from "@/components/PasswordInput";
import { handleAuthError } from "@/lib/utils";

const ResetPassword = () => {
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) { toast.error("Password must be at least 6 characters"); return; }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) { 
      toast.error(handleAuthError(error, "Failed to update password.")); 
    } else { 
      toast.success("Password updated! You can now sign in."); 
      navigate("/login"); 
    }
  };

  return (
    <div className="min-h-screen gradient-calm flex items-center justify-center px-6">
      <Card className="w-full max-w-md border-border/50 bg-card/80 backdrop-blur-sm">
        <CardHeader className="text-center space-y-2">
          <Link to="/" className="inline-flex items-center gap-2 justify-center mb-2">
            <Heart className="w-5 h-5 text-primary" />
            <span className="font-display text-xl font-semibold text-foreground">CalmMinds</span>
          </Link>
          <CardTitle className="font-display text-2xl">Set new password</CardTitle>
          <CardDescription>Choose a new password for your account</CardDescription>
        </CardHeader>
        <form onSubmit={handleReset}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="password">New password</Label>
              <PasswordInput id="password" placeholder="At least 6 characters" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} autoComplete="new-password" className="rounded-xl" />
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-4">
            <Button type="submit" variant="calm" className="w-full" disabled={loading}>
              {loading ? "Updating..." : "Update password"}
            </Button>
            <Link to="/login" className="text-sm text-muted-foreground hover:text-primary transition-colors">← Back to sign in</Link>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
};

export default ResetPassword;
