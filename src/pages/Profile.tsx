import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { User, Save } from "lucide-react";
import { toast } from "sonner";
import Navbar from "@/components/Navbar";

const Profile = () => {
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { navigate("/login"); return; }

      const { data } = await supabase
        .from("profiles")
        .select("display_name")
        .eq("user_id", session.user.id)
        .single();

      if (data) setDisplayName(data.display_name);
      setLoading(false);
    };
    init();
  }, [navigate]);

  const handleSave = async () => {
    setSaving(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    const name = displayName.trim() || "Anonymous";

    const { error } = await supabase
      .from("profiles")
      .update({ display_name: name })
      .eq("user_id", session.user.id);

    if (error) {
      toast.error("Could not save. Please try again.");
    } else {
      toast.success("Display name updated 💚");
    }
    setSaving(false);
  };

  if (loading) return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />
      <div className="flex-1 flex items-center justify-center">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />
      <div className="flex-1 pt-20 pb-8 px-4 max-w-md mx-auto w-full">
        <Card className="border-border/50">
          <CardHeader className="text-center">
            <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-2">
              <User className="w-7 h-7 text-primary" />
            </div>
            <CardTitle className="font-display text-xl">Your Profile</CardTitle>
            <CardDescription>
              Choose a display name or stay anonymous — it's completely up to you.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="displayName">Display Name</Label>
              <Input
                id="displayName"
                placeholder="Anonymous"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="rounded-xl"
                autoComplete="username"
              />
              <p className="text-xs text-muted-foreground">
                This name will be shown in support groups. Leave empty to stay anonymous.
              </p>
            </div>
            <Button variant="calm" onClick={handleSave} disabled={saving} className="w-full">
              <Save className="w-4 h-4 mr-1" />
              {saving ? "Saving..." : "Save"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Profile;
