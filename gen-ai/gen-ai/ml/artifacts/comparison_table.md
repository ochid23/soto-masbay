| Model | Accuracy | F1 macro | Recall negatif | Precision negatif | F1 negatif | F1 positif |
|---|---|---|---|---|---|---|
| Baseline (kelas mayoritas) | 0.8947 | 0.4722 | 0.0000 | 0.0000 | 0.0000 | 0.9444 |
| SVM default | 0.9345 | 0.7859 | 0.4815 | 0.8228 | 0.6075 | 0.9643 |
| SVM class_weight=balanced | 0.9376 | 0.8240 | 0.6370 | 0.7350 | 0.6825 | 0.9654 |
| Random Forest default | 0.9142 | 0.6334 | 0.1852 | 1.0000 | 0.3125 | 0.9542 |
| Random Forest class_weight=balanced | 0.9111 | 0.6155 | 0.1630 | 0.9565 | 0.2785 | 0.9526 |
| SVM tuned **(terpilih)** | 0.9360 | 0.8280 | 0.6815 | 0.7023 | 0.6917 | 0.9643 |
| Random Forest tuned | 0.9345 | 0.7912 | 0.5037 | 0.8000 | 0.6182 | 0.9642 |
| SVM tuned + augmentasi | 0.9321 | 0.8051 | 0.5926 | 0.7143 | 0.6478 | 0.9625 |
| Random Forest tuned + augmentasi | 0.9197 | 0.7000 | 0.3037 | 0.8200 | 0.4432 | 0.9567 |
