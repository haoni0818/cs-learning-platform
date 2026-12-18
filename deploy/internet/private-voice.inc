# Optional, inside a separate private HTTPS server reachable only over
# the school network or VPN. Do not include in the public student server.
# Ticket issuance and original Bearer access remain on the private origin.
location = /v1/voice/stream {
    access_log off;
    error_log /dev/null crit;
    if ($request_method != GET) { return 405; }
    if ($args != "") { return 400; }
    if ($http_origin != "https://$http_host") { return 403; }
    if ($http_upgrade !~* "^websocket$") { return 400; }
    if ($http_x_cs_workspace != "") { return 403; }
    client_max_body_size 1k;
    proxy_pass http://127.0.0.1:8000;
    proxy_http_version 1.1;
    proxy_set_header Host $http_host;
    proxy_set_header Origin $http_origin;
    proxy_set_header Upgrade websocket;
    proxy_set_header Connection upgrade;
    proxy_set_header Sec-WebSocket-Protocol $http_sec_websocket_protocol;
    proxy_set_header Authorization "";
    proxy_set_header Cookie "";
    proxy_set_header X-CS-Workspace "";
    proxy_read_timeout 95s;
    proxy_send_timeout 95s;
    proxy_buffering off;
    proxy_cache off;
}
