#!/bin/sh
# Egress firewall for the scanner host (GS-23, PLAN §9 "Lock down the network"). Run as root on the
# VPS after Docker is installed, and again after every reboot (or install iptables-persistent).
# Rules go in DOCKER-USER, the chain Docker leaves to us for container traffic: ufw and plain
# INPUT/OUTPUT rules do not see packets from containers. The host itself is also blocked via OUTPUT.
set -eu

PRIVATE_V4="0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12 192.0.0.0/24 192.168.0.0/16 198.18.0.0/15 224.0.0.0/4 240.0.0.0/4"
PRIVATE_V6="::1/128 fc00::/7 fe80::/10 ff00::/8 ::ffff:0:0/96"

iptables -F DOCKER-USER
for net in $PRIVATE_V4; do
  iptables -A DOCKER-USER -d "$net" -m conntrack --ctstate NEW -j DROP
done
iptables -A DOCKER-USER -j RETURN

# Containers must not reach the host itself (bridge gateway, or the VPS's public IP via hairpin):
# that traffic goes through INPUT, not DOCKER-USER. Replies to the host's own connections still pass.
iptables -C INPUT -i br+ -m conntrack --ctstate NEW -j DROP 2>/dev/null || iptables -I INPUT -i br+ -m conntrack --ctstate NEW -j DROP
iptables -C INPUT -i docker0 -m conntrack --ctstate NEW -j DROP 2>/dev/null || iptables -I INPUT -i docker0 -m conntrack --ctstate NEW -j DROP

# The cloud metadata address must be unreachable from the host as well.
iptables -C OUTPUT -d 169.254.169.254 -j DROP 2>/dev/null || iptables -I OUTPUT -d 169.254.169.254 -j DROP

if command -v ip6tables >/dev/null && ip6tables -L DOCKER-USER >/dev/null 2>&1; then
  ip6tables -F DOCKER-USER
  for net in $PRIVATE_V6; do
    ip6tables -A DOCKER-USER -d "$net" -m conntrack --ctstate NEW -j DROP
  done
  ip6tables -A DOCKER-USER -j RETURN
fi
echo "egress firewall installed; check it with check-egress.ts (see README.md here)"
