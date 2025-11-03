# Delete column

1. Find the column IDs

```
curl -s http://127.0.0.1:8000/columns | jq '.[] | {id, name, position}'
```

2. Delete with curl
```
curl -X DELETE http://127.0.0.1:8000/columns/<DUPLICATE_ID>
```
