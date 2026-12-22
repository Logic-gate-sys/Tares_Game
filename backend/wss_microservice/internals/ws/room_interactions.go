package ws

import (
	"errors"
	"strings"
	"strconv"
	"time"
	"unicode"
	"unicode/utf8"
)

const (
	maxChatMessageRunes = 180
	chatCooldown       = time.Second
)

var allowedReactions = map[string]struct{}{
	"🔥": {},
	"👏": {},
	"😂": {},
	"❤️": {},
	"😮": {},
	"🎉": {},
}

func normalizeChatMessage(input string) (string, error) {
	message := strings.TrimSpace(input)
	if message == "" {
		return "", errors.New("message cannot be empty")
	}
	if utf8.RuneCountInString(message) > maxChatMessageRunes {
		return "", errors.New("message must be 180 characters or fewer")
	}
	for _, char := range message {
		if unicode.IsControl(char) {
			return "", errors.New("message contains unsupported control characters")
		}
	}
	return message, nil
}

func isAllowedReaction(reaction string) bool {
	_, ok := allowedReactions[reaction]
	return ok
}

func canSendChat(lastSent, now time.Time) bool {
	return lastSent.IsZero() || now.Sub(lastSent) >= chatCooldown
}

func readyCount(players map[int32]bool) int {
	count := 0
	for _, ready := range players {
		if ready {
			count++
		}
	}
	return count
}

func serializeReadyPlayers(players map[int32]bool) map[string]bool {
	result := make(map[string]bool, len(players))
	for id, ready := range players {
		result[strconv.FormatInt(int64(id), 10)] = ready
	}
	return result
}
