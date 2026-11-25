import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, LogOut, Trash2, User } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PhotoCropper, type CropSource } from "@/components/PhotoCropper";
import { useStoredPhotoSrc } from "@/components/PlayerPhoto";
import { getMyAvatarPath, removeAvatar, uploadAvatar } from "@/lib/profile-queries";
import { avatarCandidates, initialsFrom } from "@/lib/profile";

type Props = {
  userId: string;
  email: string | undefined;
  /** Nome da conta (Google) ou da própria carta, para as iniciais. */
  displayName: string | null;
  /** Foto da própria carta na seção ativa (caminho no bucket ou URL antiga). */
  cardPhotoUrl: string | null;
  onSignOut: () => void;
};

/** Avatar do header com o menu da conta: foto de perfil → foto da carta → iniciais → ícone. */
export function AccountMenu({ userId, email, displayName, cardPhotoUrl, onSignOut }: Props) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [cropSource, setCropSource] = useState<CropSource | null>(null);
  const [failed, setFailed] = useState<string[]>([]);

  const avatarQuery = useQuery({
    queryKey: ["profile-avatar", userId],
    queryFn: () => getMyAvatarPath(userId),
    staleTime: 5 * 60_000,
  });
  const avatarPath = avatarQuery.data ?? null;

  const profileSrc = useStoredPhotoSrc(avatarPath);
  const cardSrc = useStoredPhotoSrc(cardPhotoUrl);
  const src = avatarCandidates(profileSrc, cardSrc).find((url) => !failed.includes(url)) ?? null;
  const initials = initialsFrom(displayName);

  useEffect(() => setFailed([]), [profileSrc, cardSrc]);

  const uploadMutation = useMutation({
    mutationFn: (dataUrl: string) => uploadAvatar(userId, dataUrl, avatarPath),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["profile-avatar", userId] });
      toast.success("Foto de perfil atualizada.");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar a foto."),
  });

  const removeMutation = useMutation({
    mutationFn: () => removeAvatar(userId, avatarPath),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["profile-avatar", userId] });
      toast.success("Foto de perfil removida.");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Não foi possível remover a foto."),
  });

  function handleFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Escolha um arquivo de imagem.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("A foto deve ter no máximo 5 MB.");
      return;
    }
    setCropSource({ file, url: URL.createObjectURL(file) });
  }

  function closeCropper() {
    if (cropSource) URL.revokeObjectURL(cropSource.url);
    setCropSource(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  const busy = uploadMutation.isPending || removeMutation.isPending;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Menu da conta"
            className="shrink-0 overflow-hidden rounded-full border border-border bg-card p-0 hover:border-primary/50"
          >
            <Avatar className="h-full w-full">
              {src && (
                <AvatarImage
                  key={src}
                  src={src}
                  alt=""
                  className="object-cover"
                  onLoadingStatusChange={(status) => {
                    if (status === "error") setFailed((prev) => [...prev, src]);
                  }}
                />
              )}
              <AvatarFallback className="bg-card text-xs font-bold text-muted-foreground">
                {initials || <User className="h-4 w-4" />}
              </AvatarFallback>
            </Avatar>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          {email && (
            <>
              <DropdownMenuLabel className="max-w-full truncate text-xs font-normal text-muted-foreground">
                {email}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem disabled={busy} onClick={() => fileRef.current?.click()}>
            <Camera className="mr-2 h-4 w-4" />
            Alterar foto
          </DropdownMenuItem>
          {avatarPath && (
            <DropdownMenuItem disabled={busy} onClick={() => removeMutation.mutate()}>
              <Trash2 className="mr-2 h-4 w-4" />
              Remover foto
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onSignOut} className="text-destructive focus:text-destructive">
            <LogOut className="mr-2 h-4 w-4" />
            Sair
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      <PhotoCropper
        source={cropSource}
        onCancel={closeCropper}
        onConfirm={(adjusted) => {
          closeCropper();
          uploadMutation.mutate(adjusted);
        }}
      />
    </>
  );
}
