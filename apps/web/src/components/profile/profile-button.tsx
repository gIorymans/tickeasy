import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/** Account actions wrap and grow vertically when users enlarge text to 200%. */
export function ProfileButton({ className, ...props }: ButtonProps) {
    return (
        <Button
            {...props}
            className={cn(
                "h-auto max-w-full whitespace-normal py-md",
                props.variant === "tertiary" ? "min-h-tap-min" : "min-h-3xl",
                className,
            )}
        />
    );
}
