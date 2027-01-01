// Package mailroute keeps automated senders separate from the human inbox.
package mailroute

import (
	"net/mail"
	"os"
	"strings"
)

// Automated preserves the verified domain and display name, including staging.
func Automated() string {
	sender, err := mail.ParseAddress(strings.TrimSpace(os.Getenv("RESEND_FROM")))
	if err != nil {
		return ""
	}
	_, domain, ok := strings.Cut(sender.Address, "@")
	if !ok || domain == "" {
		return ""
	}
	address := "noreply@" + domain
	if sender.Name == "" {
		return address
	}
	sender.Address = address
	return sender.String()
}

func Support() string {
	if addr := strings.TrimSpace(os.Getenv("RESEND_SUPPORT_REPLY_TO")); addr != "" {
		return addr
	}
	return strings.TrimSpace(os.Getenv("RESEND_REPLY_TO"))
}
