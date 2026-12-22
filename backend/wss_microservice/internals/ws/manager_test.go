package ws

import "testing"

func TestDisconnectedRoomAssociationIsConsumedOnce(t *testing.T) {
	manager := &roomManager{
		disconnectedRooms: make(map[int32]string),
	}

	manager.rememberRoom(42, "room-123")

	roomID, ok := manager.takeDisconnectedRoom(42)
	if !ok {
		t.Fatal("expected a disconnected room association")
	}
	if roomID != "room-123" {
		t.Fatalf("expected room-123, got %q", roomID)
	}

	if _, ok := manager.takeDisconnectedRoom(42); ok {
		t.Fatal("expected the room association to be consumed")
	}
}
